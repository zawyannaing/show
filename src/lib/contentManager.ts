import { Herb, EmergencyProtocol, EmergencyHotline, SeniorHealthTopic, CustomSymptomRemedy } from '../types';
import { HERBS_DATA } from '../data/herbs';
import { PROTOCOLS_DATA } from '../data/protocols';
import { HOTLINES_DATA } from '../data/hotlines';
import { SENIOR_HEALTH_DATA } from '../data/seniorHealth';
import { DEFAULT_SYMPTOMS } from '../data/symptoms';

// Storage keys
const STORAGE_KEYS = {
  HERBS: 'tmhip_custom_herbs',
  PROTOCOLS: 'tmhip_custom_protocols',
  HOTLINES: 'tmhip_custom_hotlines',
  SENIOR: 'tmhip_custom_senior',
  SYMPTOMS: 'tmhip_custom_symptom_remedies',
};

/**
 * Normalizes string for deduplication (removes spaces, punctuation, lowercase)
 */
function normalizeHerbKey(str?: string | null): string {
  if (!str) return '';
  return str.toLowerCase().replace(/[\s\-_.,()]/g, '').trim();
}

/**
 * Deduplicates an array of herbs, keeping the most complete / customized version of each unique species.
 * Matches on: ID, scientificName, myanmarName, or englishName.
 */
export function deduplicateHerbs(herbs: Herb[]): Herb[] {
  if (!Array.isArray(herbs) || herbs.length === 0) return [];

  const seenIds = new Set<string>();
  const seenScientific = new Set<string>();
  const seenMyanmar = new Set<string>();
  const seenEnglish = new Set<string>();

  const result: Herb[] = [];

  for (const herb of herbs) {
    if (!herb || (!herb.id && !herb.scientificName && !herb.myanmarName)) continue;

    const normId = normalizeHerbKey(herb.id);
    const normSci = normalizeHerbKey(herb.scientificName);
    const normMy = normalizeHerbKey(herb.myanmarName);
    const normEn = normalizeHerbKey(herb.englishName);

    // Check if we've already included this plant under another ID or duplicate entry
    const isDupId = normId && seenIds.has(normId);
    const isDupSci = normSci && seenScientific.has(normSci);
    const isDupMy = normMy && seenMyanmar.has(normMy);
    const isDupEn = normEn && seenEnglish.has(normEn);

    if (isDupId || isDupSci || (normMy && isDupMy && normEn && isDupEn)) {
      // Find the existing entry in result and merge with current
      const existingIdx = result.findIndex(h => 
        (normId && normalizeHerbKey(h.id) === normId) ||
        (normSci && normalizeHerbKey(h.scientificName) === normSci) ||
        (normMy && normalizeHerbKey(h.myanmarName) === normMy) ||
        (normEn && normalizeHerbKey(h.englishName) === normEn)
      );

      if (existingIdx !== -1) {
        const existing = result[existingIdx];
        // If current herb has a custom photo while existing has default placeholder, prioritize current photo
        const hasCustomPhoto = herb.imageUrl && (
          herb.imageUrl.includes('supabase') || 
          herb.imageUrl.includes('uploads') || 
          herb.imageUrl.startsWith('data:')
        );
        const existingHasCustomPhoto = existing.imageUrl && (
          existing.imageUrl.includes('supabase') || 
          existing.imageUrl.includes('uploads') || 
          existing.imageUrl.startsWith('data:')
        );

        const chosenImage = hasCustomPhoto
          ? herb.imageUrl
          : (existingHasCustomPhoto ? existing.imageUrl : (herb.imageUrl || existing.imageUrl));

        result[existingIdx] = {
          ...existing,
          ...herb,
          id: existing.id || herb.id,
          imageUrl: chosenImage,
          myanmarName: herb.myanmarName || existing.myanmarName,
          scientificName: herb.scientificName || existing.scientificName,
          englishName: herb.englishName || existing.englishName,
        };
      }
      continue;
    }

    if (normId) seenIds.add(normId);
    if (normSci) seenScientific.add(normSci);
    if (normMy) seenMyanmar.add(normMy);
    if (normEn) seenEnglish.add(normEn);

    result.push(herb);
  }

  return result;
}

// --- HERBS (Medicinal Plants) ---
export function getManagedHerbs(): Herb[] {
  if (typeof window === 'undefined') return HERBS_DATA;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.HERBS);
    if (!saved) return deduplicateHerbs(HERBS_DATA);
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const merged = parsed.map((item: Herb) => {
        const defaultHerb = HERBS_DATA.find(h => 
          h.id === item.id || 
          (item.scientificName && normalizeHerbKey(h.scientificName) === normalizeHerbKey(item.scientificName)) ||
          (item.myanmarName && normalizeHerbKey(h.myanmarName) === normalizeHerbKey(item.myanmarName))
        );
        if (!defaultHerb) return item;
        return {
          ...defaultHerb,
          ...item,
          imageUrl: item.imageUrl || defaultHerb.imageUrl,
          myanmarName: item.myanmarName || defaultHerb.myanmarName,
          myanmarDescription: item.myanmarDescription || defaultHerb.myanmarDescription,
          dosageMy: item.dosageMy || defaultHerb.dosageMy,
          preparationMy: item.preparationMy || defaultHerb.preparationMy,
          clinicalIndicationMy: item.clinicalIndicationMy || defaultHerb.clinicalIndicationMy,
          pharmaceuticalPartMy: item.pharmaceuticalPartMy || defaultHerb.pharmaceuticalPartMy,
          chemicalFamilyMy: item.chemicalFamilyMy || defaultHerb.chemicalFamilyMy,
          tagsMy: (item.tagsMy && item.tagsMy.length > 0) ? item.tagsMy : defaultHerb.tagsMy,
          activeCompoundsMy: (item.activeCompoundsMy && item.activeCompoundsMy.length > 0) ? item.activeCompoundsMy : defaultHerb.activeCompoundsMy,
          traditionalUsesMy: (item.traditionalUsesMy && item.traditionalUsesMy.length > 0) ? item.traditionalUsesMy : defaultHerb.traditionalUsesMy,
          contraindicationsMy: (item.contraindicationsMy && item.contraindicationsMy.length > 0) ? item.contraindicationsMy : defaultHerb.contraindicationsMy,
        };
      });

      // Filter default herbs that haven't been loaded
      const existingIds = new Set(merged.map((item: Herb) => item.id));
      const existingSci = new Set(merged.map((item: Herb) => normalizeHerbKey(item.scientificName)));
      const existingMy = new Set(merged.map((item: Herb) => normalizeHerbKey(item.myanmarName)));

      const newDefaults = HERBS_DATA.filter(h => 
        !existingIds.has(h.id) &&
        !existingSci.has(normalizeHerbKey(h.scientificName)) &&
        !existingMy.has(normalizeHerbKey(h.myanmarName))
      );

      return deduplicateHerbs([...merged, ...newDefaults]);
    }
    return deduplicateHerbs(HERBS_DATA);
  } catch (e) {
    console.error('Failed to parse managed herbs:', e);
    return deduplicateHerbs(HERBS_DATA);
  }
}

export function saveManagedHerbs(herbs: Herb[]): void {
  if (typeof window === 'undefined') return;
  const cleanList = deduplicateHerbs(herbs);
  localStorage.setItem(STORAGE_KEYS.HERBS, JSON.stringify(cleanList));
  window.dispatchEvent(new Event('tmhip_content_updated'));

  // Broadcast to server in background so all other devices receive the changes immediately
  fetch('/api/plants', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ herbs: cleanList })
  }).catch(err => {
    console.warn('Server plants sync notice:', err?.message || err);
  });
}

/**
 * Asynchronously fetch synchronized plants from server (cross-device sync)
 */
export async function syncHerbsWithServer(): Promise<Herb[]> {
  if (typeof window === 'undefined') return HERBS_DATA;
  try {
    const res = await fetch('/api/plants', { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.herbs) && data.herbs.length > 0) {
        const deduplicated = deduplicateHerbs(data.herbs);
        localStorage.setItem(STORAGE_KEYS.HERBS, JSON.stringify(deduplicated));
        window.dispatchEvent(new Event('tmhip_content_updated'));
        return deduplicated;
      }
    }
  } catch (err) {
    // offline or server unavailable, fall back to localStorage
  }
  return getManagedHerbs();
}

export function resetHerbsToDefault(): Herb[] {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEYS.HERBS);
    window.dispatchEvent(new Event('tmhip_content_updated'));

    fetch('/api/plants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reset: true })
    }).catch(err => console.warn('Server reset notice:', err));
  }
  return deduplicateHerbs(HERBS_DATA);
}

// --- EMERGENCY PROTOCOLS (First Aid) ---
export function getManagedProtocols(): EmergencyProtocol[] {
  if (typeof window === 'undefined') return PROTOCOLS_DATA;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PROTOCOLS);
    if (!saved) return PROTOCOLS_DATA;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : PROTOCOLS_DATA;
  } catch (e) {
    console.error('Failed to parse managed protocols:', e);
    return PROTOCOLS_DATA;
  }
}

export function saveManagedProtocols(protocols: EmergencyProtocol[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEYS.PROTOCOLS, JSON.stringify(protocols));
  window.dispatchEvent(new Event('tmhip_content_updated'));
}

export function resetProtocolsToDefault(): EmergencyProtocol[] {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEYS.PROTOCOLS);
    window.dispatchEvent(new Event('tmhip_content_updated'));
  }
  return PROTOCOLS_DATA;
}

// --- EMERGENCY HOTLINES & PHONES ---
export function getManagedHotlines(): EmergencyHotline[] {
  if (typeof window === 'undefined') return HOTLINES_DATA;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.HOTLINES);
    if (!saved) return HOTLINES_DATA;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : HOTLINES_DATA;
  } catch (e) {
    console.error('Failed to parse managed hotlines:', e);
    return HOTLINES_DATA;
  }
}

export function saveManagedHotlines(hotlines: EmergencyHotline[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEYS.HOTLINES, JSON.stringify(hotlines));
  window.dispatchEvent(new Event('tmhip_content_updated'));
}

export function resetHotlinesToDefault(): EmergencyHotline[] {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEYS.HOTLINES);
    window.dispatchEvent(new Event('tmhip_content_updated'));
  }
  return HOTLINES_DATA;
}

// --- 40+ SENIOR CARE TOPICS ---
export function getManagedSeniorTopics(): SeniorHealthTopic[] {
  if (typeof window === 'undefined') return SENIOR_HEALTH_DATA;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SENIOR);
    if (!saved) return SENIOR_HEALTH_DATA;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SENIOR_HEALTH_DATA;
  } catch (e) {
    console.error('Failed to parse managed senior topics:', e);
    return SENIOR_HEALTH_DATA;
  }
}

export function saveManagedSeniorTopics(topics: SeniorHealthTopic[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEYS.SENIOR, JSON.stringify(topics));
  window.dispatchEvent(new Event('tmhip_content_updated'));
}

export function resetSeniorTopicsToDefault(): SeniorHealthTopic[] {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEYS.SENIOR);
    window.dispatchEvent(new Event('tmhip_content_updated'));
  }
  return SENIOR_HEALTH_DATA;
}

// --- SYMPTOMS & HOME REMEDIES ---
export function getManagedSymptoms(): CustomSymptomRemedy[] {
  if (typeof window === 'undefined') return DEFAULT_SYMPTOMS;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SYMPTOMS);
    if (!saved) return DEFAULT_SYMPTOMS;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SYMPTOMS;
  } catch (e) {
    console.error('Failed to parse managed symptoms:', e);
    return DEFAULT_SYMPTOMS;
  }
}

export function saveManagedSymptoms(symptoms: CustomSymptomRemedy[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEYS.SYMPTOMS, JSON.stringify(symptoms));
  window.dispatchEvent(new Event('tmhip_content_updated'));
}

export function resetSymptomsToDefault(): CustomSymptomRemedy[] {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEYS.SYMPTOMS);
    window.dispatchEvent(new Event('tmhip_content_updated'));
  }
  return DEFAULT_SYMPTOMS;
}
