/**
 * Build the system prompt from the template file + dynamic variables.
 *
 * The template lives at services/infra/prompts/health-assistant.md
 * and uses {{variable}} syntax. Edit the .md file to change the prompt
 * without touching code — just restart the dev server.
 */

import { readFileSync } from 'fs';
import { join } from 'path';

interface ProfileContext {
  first_name?: string | null;
  last_name?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  blood_type?: string | null;
  allergies?: string[] | null;
  chronic_conditions?: string[] | null;
  family_chronic_diseases?: string[] | null;
  is_smoker?: boolean | null;
  is_nicotine_user?: boolean | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  important_notes?: string | null;
}

// Cache the template in memory (loaded once at startup)
let cachedTemplate: string | null = null;

function loadTemplate(): string {
  if (cachedTemplate) return cachedTemplate;

  const templatePath = process.env.SYSTEM_PROMPT_PATH
    || join(process.cwd(), '..', '..', 'services', 'infra', 'prompts', 'health-assistant.md');

  try {
    cachedTemplate = readFileSync(templatePath, 'utf-8');
  } catch {
    // Fallback: try relative to project root
    try {
      const altPath = join(process.cwd(), 'services', 'infra', 'prompts', 'health-assistant.md');
      cachedTemplate = readFileSync(altPath, 'utf-8');
    } catch {
      console.error('[prompt] Could not load template from file, using inline fallback');
      cachedTemplate = `You are a health records assistant for Halaty. Help {{patient_name}} understand their health data.\n\n{{profile_data}}\n\n## Retrieved Health Data\n{{health_data}}\n\n{{attachment_data}}`;
    }
  }

  return cachedTemplate;
}

/**
 * Format profile health data into a readable string.
 */
export function buildProfileSection(name: string, profile?: ProfileContext): string {
  if (!profile) return '';

  const parts: string[] = [];
  if (profile.date_of_birth) parts.push(`Date of birth: ${profile.date_of_birth}`);
  if (profile.gender) parts.push(`Gender: ${profile.gender}`);
  if (profile.blood_type) parts.push(`Blood type: ${profile.blood_type}`);
  if (profile.height_cm) parts.push(`Height: ${profile.height_cm} cm`);
  if (profile.weight_kg) parts.push(`Weight: ${profile.weight_kg} kg`);
  if (profile.allergies?.length) parts.push(`Allergies: ${profile.allergies.join(', ')}`);
  if (profile.chronic_conditions?.length) parts.push(`Chronic conditions: ${profile.chronic_conditions.join(', ')}`);
  if (profile.family_chronic_diseases?.length) parts.push(`Family medical history: ${profile.family_chronic_diseases.join(', ')}`);
  if (profile.is_smoker) parts.push('Smoker: yes');
  if (profile.is_nicotine_user) parts.push('Nicotine user: yes');
  if (profile.important_notes) parts.push(`Important notes: ${profile.important_notes}`);

  if (parts.length === 0) return '';
  return `## Patient Profile (${name})\n${parts.join('\n')}`;
}

/**
 * Build the complete system prompt from template + variables.
 */
export function buildSystemPrompt(
  patientName: string,
  profile: ProfileContext | undefined,
  healthData: string,
  attachmentData: string,
): string {
  const template = loadTemplate();

  const variables: Record<string, string> = {
    patient_name: patientName || 'the user',
    profile_data: buildProfileSection(patientName, profile),
    health_data: healthData || 'No specific health data retrieved for this query.',
    attachment_data: attachmentData || '',
  };

  // Replace all {{variable}} placeholders
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? '');
}
