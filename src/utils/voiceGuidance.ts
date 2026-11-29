/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

let lastSpokenKey = '';

export function isVoiceGuidanceSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Speak a navigation or pedestrian road-crossing instruction via browser Web Speech API.
 * Deduplicates repeated triggers with identical dedupKey while keeping turning alerts responsive.
 */
export function speakNavigationMessage(
  text: string,
  dedupKey?: string,
  options?: { interrupt?: boolean }
): boolean {
  if (!isVoiceGuidanceSupported() || !text || !text.trim()) {
    return false;
  }

  if (dedupKey && dedupKey === lastSpokenKey) {
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    if (options?.interrupt !== false) {
      synth.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = 'en-IN';
    utterance.rate = 0.98;
    utterance.pitch = 1.0;

    if (dedupKey) {
      lastSpokenKey = dedupKey;
    }

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopVoiceGuidance(): void {
  lastSpokenKey = '';
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech synthesis cancellation errors
    }
  }
}

export function resetVoiceDedup(): void {
  lastSpokenKey = '';
}
