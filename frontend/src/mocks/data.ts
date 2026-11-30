/*
 * SYNTHETIC demo data. Every vendor, firm and finding here is INVENTED. They are styled
 * after IT, cloud and AI vendors but are not real companies. Never put real vendor names,
 * real SOC report content or real findings in this repository (CLAUDE.md rule 2, O-4).
 *
 * All names live in this one file so the demo can be re-skinned without touching logic.
 */
import type { NewVendor } from '@/api/vendors'

export interface SeedVendor extends NewVendor {
  vendorId: string
}

export const SEED_VENDORS: SeedVendor[] = [
  { vendorId: 'ven-001', name: 'Nimbus Web Services', category: 'Cloud infrastructure', systems: ['Compute and Storage', 'Managed Databases'], criticality: 'High', owner: 'Cloud Platform team' },
  { vendorId: 'ven-002', name: 'Stratus Workplace Cloud', category: 'Productivity and identity', systems: ['Productivity Suite', 'Identity Directory'], criticality: 'High', owner: 'End User Computing' },
  { vendorId: 'ven-003', name: 'Conversa AI', category: 'Conversational AI platform', systems: ['Virtual Assistant Platform'], criticality: 'Medium', owner: 'Digital Channels' },
  { vendorId: 'ven-004', name: 'Lumina AI Labs', category: 'Generative AI models', systems: ['Model API', 'Enterprise Chat'], criticality: 'High', owner: 'AI Enablement' },
  { vendorId: 'ven-005', name: 'Helix DevOps', category: 'Developer tooling', systems: ['CI/CD Platform'], criticality: 'Medium', owner: 'Engineering Productivity' },
  { vendorId: 'ven-006', name: 'Vaultline Security', category: 'Endpoint security', systems: ['Endpoint Protection'], criticality: 'High', owner: 'Security Operations' },
  { vendorId: 'ven-007', name: 'Quasar Data Cloud', category: 'Data platform', systems: ['Data Warehouse'], criticality: 'Medium', owner: 'Data Engineering' },
]

/** Invented audit firms and subservice organisations. */
export const AUDITORS = ['Grantham & Rowe LLP', 'Meridian Assurance LLP', 'Calder Brooks CPAs']
export const SUBSERVICE = {
  colo: 'Atlas Colocation Partners',
  email: 'Postwave Messaging',
  gpu: 'Kepler GPU Cloud',
  pay: 'Ridgeway Billing',
}

export const ANALYST = 'Test Analyst'
