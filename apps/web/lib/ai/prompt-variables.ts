/**
 * Build dynamic variables for the LiteLLM prompt template.
 *
 * The system prompt itself lives in LiteLLM's prompt management
 * (Experimental → Prompts in the dashboard at localhost:4000/ui).
 * This file only builds the dynamic variables that get substituted
 * into the template's {{variable}} placeholders.
 */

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

/**
 * Format profile health data into a readable string for the LLM.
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
 * Build all prompt variables for the LiteLLM prompt template.
 */
export function buildPromptVariables(
  patientName: string,
  profile: ProfileContext | undefined,
  healthData: string,
  attachmentData: string,
): Record<string, string> {
  return {
    patient_name: patientName || 'the user',
    profile_data: buildProfileSection(patientName, profile),
    health_data: healthData || 'No specific health data retrieved for this query.',
    attachment_data: attachmentData || '',
  };
}
