// Package main is the entrypoint for the MR Training API server.
// It loads config once, initializes Infisical secrets, connects Postgres/Redis/NATS,
// builds the HTTP server via Wire, registers routes & observability, and performs
// coordinated graceful shutdown.
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/nats-io/nats.go"
	"go.uber.org/zap"

	firebase "firebase.google.com/go/v4"
	"google.golang.org/api/option"

	"github.com/innotechlabs01/mr-training-api/internal/application/authregister"
	runningapp "github.com/innotechlabs01/mr-training-api/internal/application/running"
	userapp "github.com/innotechlabs01/mr-training-api/internal/application/user"
	athleteConsumer "github.com/innotechlabs01/mr-training-api/internal/athlete"
	"github.com/innotechlabs01/mr-training-api/internal/config"
	domainuser "github.com/innotechlabs01/mr-training-api/internal/domain/user"
	"github.com/innotechlabs01/mr-training-api/internal/handlers"
	cacheinfrastructure "github.com/innotechlabs01/mr-training-api/internal/infrastructure/cache"
	"github.com/innotechlabs01/mr-training-api/internal/infrastructure/database"
	"github.com/innotechlabs01/mr-training-api/internal/infrastructure/infisical"
	inviteinfrastructure "github.com/innotechlabs01/mr-training-api/internal/infrastructure/invite"
	natsInfra "github.com/innotechlabs01/mr-training-api/internal/infrastructure/nats"
	"github.com/innotechlabs01/mr-training-api/internal/infrastructure/realtime"
	userinfra "github.com/innotechlabs01/mr-training-api/internal/infrastructure/user"
	httphandlers "github.com/innotechlabs01/mr-training-api/internal/interfaces/http/handlers"
	"github.com/innotechlabs01/mr-training-api/internal/interfaces/http/routes"
	"github.com/innotechlabs01/mr-training-api/internal/logger"
	"github.com/innotechlabs01/mr-training-api/internal/middleware"
	"github.com/innotechlabs01/mr-training-api/internal/pkg/eventbus"
	"github.com/innotechlabs01/mr-training-api/internal/workers"
	"github.com/innotechlabs01/mr-training-api/pkg/metrics"
)

// Version is set at build time via ldflags.
var Version = "0.0.5"

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	// Load configuration once.
	cfg, err := config.Load()
	if err != nil {
		zap.L().Fatal("failed to load config", zap.Error(err))
	}

	// Initialize structured logger once.
	logger.Init(cfg.LogLevel)
	defer logger.Sync()
	log := logger.L()

	log.Info("starting application",
		zap.String("app", cfg.AppName),
		zap.String("env", cfg.AppEnv),
		zap.String("version", Version),
		zap.Bool("embedded_worker", cfg.EmbeddedWorker),
	)

	// Load secrets from Infisical into cfg BEFORE InitializeApp.
	if cfg.InfisicalEnabled {
		infisicalConfig := &infisical.Config{
			Enabled:      cfg.InfisicalEnabled,
			BaseURL:      cfg.InfisicalBaseURL,
			ClientID:     cfg.InfisicalClientID,
			ClientSecret: cfg.InfisicalClientSecret,
			ProjectID:    cfg.InfisicalProjectID,
			Environment:  cfg.InfisicalEnvironment,
			SecretPath:   cfg.InfisicalSecretPath,
			CacheTTL:     5 * time.Minute,
		}

		loader, lerr := infisical.NewSecretLoader(infisicalConfig)
		if lerr != nil {
			log.Warn("failed to create infisical secret loader, continuing with environment variables", zap.Error(lerr))
		} else if lerr := loader.Load(ctx); lerr != nil {
			log.Warn("failed to load secrets from Infisical, falling back to environment variables", zap.Error(lerr))
		} else {
			overrideIfEmpty := func(dst *string, key string) {
				if *dst == "" {
					if val, gerr := loader.Get(ctx, key); gerr == nil {
						*dst = val
					}
				}
			}
			overrideIfEmpty(&cfg.ClerkSecretKey, "CLERK_SECRET_KEY")
			overrideIfEmpty(&cfg.DatabaseURL, "DATABASE_URL")
			overrideIfEmpty(&cfg.RedisURL, "REDIS_URL")
			overrideIfEmpty(&cfg.NATSURL, "NATS_URL")
			overrideIfEmpty(&cfg.WompiPrivateKey, "WOMPI_PRIVATE_KEY")
			overrideIfEmpty(&cfg.WompiEventsSecret, "WOMPI_EVENTS_SECRET")
			overrideIfEmpty(&cfg.WompiIntegritySecret, "WOMPI_INTEGRITY_SECRET")
			overrideIfEmpty(&cfg.ClerkWebhookSecret, "CLERK_WEBHOOK_SECRET")
			overrideIfEmpty(&cfg.R2AccountID, "R2_ACCOUNT_ID")
			overrideIfEmpty(&cfg.R2AccessKeyID, "R2_ACCESS_KEY_ID")
			overrideIfEmpty(&cfg.R2SecretAccessKey, "R2_SECRET_ACCESS_KEY")
			overrideIfEmpty(&cfg.R2Bucket, "R2_BUCKET")
			overrideIfEmpty(&cfg.R2Endpoint, "R2_ENDPOINT")
			log.Info("Infisical secrets loaded successfully")
		}
	}

	var db *database.DB
	var stdlibDB *sql.DB
	if cfg.DatabaseURL != "" {
		db, err = database.Connect(cfg.DatabaseURL)
		if err != nil {
			log.Error("failed to connect to database", zap.Error(err))
			os.Exit(1)
		}
		defer db.Close()
		stdlibDB = db.DB
		metrics.RegisterDBStats(stdlibDB)
		log.Info("database connected")
	} else {
		log.Warn("no database URL configured, running without database")
	}

	// Initialize Firebase Auth (mobile) if service account credentials are configured.
	var firebaseEnabled bool
	if cfg.FirebaseProjectID != "" && cfg.FirebaseClientEmail != "" && cfg.FirebasePrivateKey != "" {
		fctx := context.Background()
		creds := map[string]interface{}{
			"type":         "service_account",
			"project_id":   cfg.FirebaseProjectID,
			"private_key":  cfg.FirebasePrivateKey,
			"client_email": cfg.FirebaseClientEmail,
		}
		credJSON, jerr := json.Marshal(creds)
		if jerr != nil {
			log.Error("failed to marshal firebase credentials", zap.Error(jerr))
		} else {
			app, ferr := firebase.NewApp(fctx, &firebase.Config{ProjectID: cfg.FirebaseProjectID}, option.WithCredentialsJSON(credJSON))
			if ferr != nil {
				log.Error("failed to initialize firebase app", zap.Error(ferr))
			} else {
				authClient, acerr := app.Auth(fctx)
				if acerr != nil {
					log.Error("failed to initialize firebase auth client", zap.Error(acerr))
				} else {
					middleware.SetFirebaseAuth(authClient)
					// Firebase-authenticated users are resolved against users.firebase_uid;
					// unknown Firebase UIDs are just-in-time provisioned (users upsert
					// before user_identities) instead of returning 401 "user not found".
					// See T-001.11. Clerk fallback is unaffected.
					userService := userapp.NewService(userinfra.NewRepository(stdlibDB), nil)
					middleware.SetUserResolver(func(ctx context.Context, identity middleware.FirebaseIdentity) (string, string, error) {
						return userService.ResolveFirebaseUser(ctx, domainuser.FirebaseProfile{
							FirebaseUID:   identity.FirebaseUID,
							Email:         identity.Email,
							Name:          identity.Name,
							EmailVerified: identity.EmailVerified,
							Provider:      identity.Provider,
							ProviderID:    identity.ProviderID,
						})
					})
					firebaseEnabled = true
					log.Info("firebase auth initialized")
				}
			}
		}
	}
	metrics.RegisterDefaultCollectors()

	// Initialize Redis (cache + distributed rate limit + shared role cache, fail-open).
	var redisPing func(context.Context) error
	if cfg.RedisURL != "" {
		if redisCache, cacheErr := cacheinfrastructure.NewRedis(cfg.RedisURL); cacheErr != nil {
			log.Warn("redis cache disabled, falling back to in-memory", zap.Error(cacheErr))
			middleware.SetCache(cacheinfrastructure.NewMemory(1024))
		} else {
			defer redisCache.Close()
			redisPing = redisCache.Ping
			middleware.SetCache(redisCache)
			middleware.SetRoleCache(redisCache)
			middleware.SetRateLimitRedis(redisCache, cfg.RateLimitBackend)
			log.Info("redis cache, distributed rate limiter & role cache enabled")
		}
	} else {
		middleware.SetCache(cacheinfrastructure.NewMemory(1024))
		log.Warn("REDIS_URL not set, using in-memory response cache (LRU, max TTL 10m)")
	}

	// Connect NATS JetStream ONCE if configured.
	var (
		nc     *nats.Conn
		js     nats.JetStreamContext
		busPub eventbus.Publisher
		busSub eventbus.Subscriber
		natsUp func() bool
	)
	if cfg.NATSURL != "" && stdlibDB != nil {
		var nerr error
		nc, js, nerr = natsInfra.Connect(cfg.NATSURL)
		if nerr != nil {
			log.Warn("nats jetstream unavailable, falling back to in-memory event bus", zap.Error(nerr))
		} else {
			defer nc.Close()
			if serr := natsInfra.EnsureDomainStreams(ctx, js); serr != nil {
				log.Warn("failed ensuring NATS domain streams", zap.Error(serr))
			}
			processedStore := eventbus.NewSQLProcessedEventStore(stdlibDB)
			dlqStore := eventbus.NewSQLDeadLetterStore(stdlibDB)
			jsBus := natsInfra.NewJetStreamBus(js, processedStore, dlqStore, log)
			busPub = jsBus
			busSub = jsBus
			natsUp = nc.IsConnected
			log.Info("nats jetstream connected", zap.String("url", cfg.NATSURL))
		}
	}
	if busPub == nil || busSub == nil {
		memBus := eventbus.NewInMemoryBus()
		busPub = memBus
		busSub = memBus
	}

	// Build HTTP server via Wire using the enriched cfg & log.
	server, err := InitializeApp(ctx, cfg, log)
	if err != nil {
		log.Fatal("failed to initialize application", zap.Error(err))
	}

	// Observability & health endpoints (no auth on /health and /ready; optional METRICS_TOKEN on /metrics).
	server.App.Get("/health", handlers.HealthCheck(cfg.AppName, cfg.AppEnv, Version))
	server.App.Get("/ready", handlers.ReadinessCheckWithDeps(handlers.ReadinessDeps{
		DB:        stdlibDB,
		RedisPing: redisPing,
		NATSAlive: natsUp,
	}))
	server.App.Get("/metrics", middleware.MetricsHandler(cfg.MetricsToken))

	// Static media serving.
	server.App.Static("/uploads", "./uploads")

	// Public routes — no Clerk auth required.
	pub := server.App.Group("/public")
	pub.Get("/landing", middleware.Cache(time.Hour, "landing"), httphandlers.HandlerGetLanding(stdlibDB))
	pub.Post("/landing/contact", httphandlers.HandlerInsertLandingContact(stdlibDB))

	// Public registration-with-code (T-001.12): registered BEFORE the
	// RequireAuth middleware on the /api/v1 group so it stays public; an
	// optional bearer token still authenticates an authenticated coach caller.
	registerWithCodeHandler := httphandlers.NewRegisterWithCodeHandler(
		authregister.NewService(
			userinfra.NewRepository(stdlibDB),
			inviteinfrastructure.NewRepository(stdlibDB),
		),
	)
	routes.RegisterPublicAuthRoutes(server.App, registerWithCodeHandler, cfg.ClerkSecretKey)

	// Protected API group (Clerk or Firebase auth).
	var wiring RouteWiringResult
	if cfg.ClerkSecretKey != "" || firebaseEnabled {
		api := server.App.Group("/api/v1")

		// Security T-001.21: enforce Clerk users.is_active=1 and set the RLS
		// user context (app.current_user_id) on every authenticated request.
		// Both are no-ops when stdlibDB is nil (no database configured).
		if stdlibDB != nil {
			middleware.SetClerkActiveChecker(func(ctx context.Context, userID string) (bool, error) {
				var isActive bool
				err := stdlibDB.QueryRowContext(ctx, `SELECT is_active FROM users WHERE id = $1`, userID).Scan(&isActive)
				if errors.Is(err, sql.ErrNoRows) {
					return false, nil
				}
				if err != nil {
					return false, err
				}
				return isActive, nil
			})
			middleware.SetCurrentUserIDSetter(func(ctx context.Context, userID string) error {
				_, err := stdlibDB.ExecContext(ctx, `SELECT set_config('app.current_user_id', $1, true)`, userID)
				return err
			})
		}

		api.Use(middleware.RequireAuth(cfg.ClerkSecretKey))
		wiring = registerProtectedRoutesWithDeps(ctx, server.App, api, pub, cfg, db, log, RouteRuntimeDeps{
			Publisher: busPub,
			NATSConn:  nc,
		})
	} else {
		log.Warn("CLERK_SECRET_KEY not set, skipping protected route registration")
	}

	// Public Wompi webhook — outside auth group (Wompi sends no Clerk token)
	if wiring.SubscriptionHandler != nil {
		routes.RegisterWompiWebhookRoutes(server.App, wiring.SubscriptionHandler)
		log.Info("wompi webhook registered", zap.String("path", "/webhooks/wompi"))
	}

	// Public error webhook — outside auth group (web/mobile/cron report errors without Clerk token)
	if wiring.ErrorHandler != nil {
		routes.RegisterErrorWebhookRoutes(server.App, wiring.ErrorHandler)
		log.Info("error webhook registered", zap.String("path", "/webhooks/errors"))
	}

	// Start embedded background workers & outbox relay unless separated into cmd/worker.
	if cfg.EmbeddedWorker && stdlibDB != nil {
		if js != nil {
			consumer := athleteConsumer.NewConsumer(stdlibDB, js, log, nil)
			go func() {
				if cerr := consumer.Start(ctx); cerr != nil && ctx.Err() == nil {
					log.Error("nats athlete session consumer stopped", zap.Error(cerr))
				}
			}()
			log.Info("nats athlete session consumer started", zap.String("url", cfg.NATSURL))
		}

		if wiring.SubscriptionHandler != nil {
			subs, serr := workers.StartAll(ctx, busSub, wiring.WorkerDeps, log)
			if serr != nil {
				log.Error("failed starting embedded domain workers", zap.Error(serr))
			} else {
				defer func() {
					for _, sub := range subs {
						_ = sub.Unsubscribe()
					}
				}()
			}
		}

		dlqStore := eventbus.NewSQLDeadLetterStore(stdlibDB)
		relay := eventbus.NewRelay(stdlibDB, busPub, log).
			WithDeadLetterStore(dlqStore).
			WithRealtimeHook(func(_ context.Context, ev eventbus.DomainEvent) {
				realtime.RouteOutboxEventToLocalHubs(runningapp.DefaultHub, wiring.WSHub, ev)
			})
		go func() {
			if rerr := relay.Start(ctx); rerr != nil && ctx.Err() == nil {
				log.Error("outbox relay stopped", zap.Error(rerr))
			}
		}()
		log.Info("unified transactional outbox relay started")
	}

	// Start HTTP server.
	go func() {
		if serr := server.Start(); serr != nil {
			log.Error("server error", zap.Error(serr))
			stop()
		}
	}()

	log.Info("server started", zap.String("addr", server.Addr))

	// Wait for shutdown signal.
	<-ctx.Done()
	log.Info("shutting down gracefully...")

	if wiring.WSHub != nil {
		wiring.WSHub.Stop()
	}
	if wiring.RealtimeBridge != nil {
		wiring.RealtimeBridge.Stop()
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Error("server forced to shutdown", zap.Error(err))
	}

	log.Info("server stopped")
}
