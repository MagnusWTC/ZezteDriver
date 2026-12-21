/**
 * Tactile haptics wrapper calibrated for DX Zeztz Driver mechanical feedback.
 * Gracefully no-ops on desktop or browsers without vibration support.
 */

type HapticPattern = number | number[];

function vibrate(pattern: HapticPattern): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore restricted haptic contexts
  }
}

export const haptics = {
  tap: () => vibrate(10),
  capsemInsert: () => vibrate([14, 20, 26]),
  leverPress: () => vibrate([12, 16, 20]),
  leverCharge: () => vibrate([18, 18, 28, 18, 34]),
  capsemSpin: () => vibrate([10, 12, 10, 12, 16]),
  henshinBurst: () => vibrate([32, 24, 52]),
  abilityBurst: () => vibrate([24, 20, 38]),
  finisherBurst: () => vibrate([42, 26, 36, 22, 78]),
  superFinisherBurst: () => vibrate([48, 20, 44, 20, 56, 22, 95]),
  release: () => vibrate([16, 18, 12]),
};
