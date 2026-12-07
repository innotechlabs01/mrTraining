-- MR Training — Idempotent QA Seed (PostgreSQL)
-- Creates deterministic QA fixtures for Playwright & Maestro E2E runs:
--   1 QA coach + 1 QA athlete + active coach_athlete_links.
-- Safe to run repeatedly (ON CONFLICT DO NOTHING). Never run against production.

BEGIN;

INSERT INTO users (id, email, name, avatar_url, role, is_active, created_at, updated_at)
VALUES
  ('qa-coach-001', 'qa.coach@mrtraining.test', 'Coach QA', '', 'coach', 1, NOW(), NOW()),
  ('qa-athlete-001', 'qa.athlete@mrtraining.test', 'Atleta QA', '', 'athlete', 1, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO coaches (id, email, name, avatar_url, specializations, certifications, bio, experience_years, max_athletes, is_accepting_athletes, is_active, created_at, updated_at)
VALUES
  ('qa-coach-001', 'qa.coach@mrtraining.test', 'Coach QA', '', '["Fuerza","Running"]', '["NSCA-CSCS"]', 'Coach determinista para pruebas QA.', 8, 50, 1, 1, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO athlete_profiles (id, email, name, avatar_url, sport, experience_level, height_cm, weight_kg, emergency_contact, emergency_phone, is_active, created_at, updated_at)
VALUES
  ('qa-athlete-001', 'qa.athlete@mrtraining.test', 'Atleta QA', '', 'Running & Fuerza', 'intermediate', 175, 72, 'Contacto QA', '+573000000000', 1, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO coach_athlete_links (coach_id, athlete_id, assigned_at, is_primary, status)
VALUES
  ('qa-coach-001', 'qa-athlete-001', NOW(), 1, 'active')
ON CONFLICT (coach_id, athlete_id) DO NOTHING;

COMMIT;
