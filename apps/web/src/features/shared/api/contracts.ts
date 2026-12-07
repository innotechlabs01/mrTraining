/**
 * Shared Zod contract schemas for Go API <-> Web DTO boundaries.
 * Keeps web mappers verifiable in unit tests without hitting live servers.
 */
import { z } from 'zod';

export const GoEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().optional().default(''),
  time: z.string().optional().default(''),
  location: z.string().optional().default(''),
  modality: z.string().optional().default(''),
  format: z.enum(['lista', 'formulario', 'running']).optional(),
  capacity: z.number().int().nonnegative().optional(),
  registered_count: z.number().int().nonnegative().optional(),
});

export const GoProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  price: z.number().nonnegative(),
  stock: z.number().int().nonnegative().optional().default(0),
  category: z.string().optional().default(''),
  is_active: z.boolean().optional().default(true),
});

export const GoSaleSchema = z.object({
  id: z.string().min(1),
  product_id: z.string().min(1),
  quantity: z.number().int().positive(),
  total: z.number().nonnegative(),
  created_at: z.string().optional().default(''),
});

export const GoPlanSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  price: z.number().nonnegative(),
  currency: z.string().min(1).default('COP'),
  billing_period: z.string().optional().default('monthly'),
  is_active: z.boolean().optional().default(true),
});

export type GoEventDTO = z.infer<typeof GoEventSchema>;
export type GoProductDTO = z.infer<typeof GoProductSchema>;
export type GoSaleDTO = z.infer<typeof GoSaleSchema>;
export type GoPlanDTO = z.infer<typeof GoPlanSchema>;
