import { config } from '@/config/store';
import { isLiveHost } from '@/core/hosts';
import { trackVisibility } from '@/core/lifecycle';
import { trackPlayer } from '@/core/player';
import { startSkipEngine } from './skip';
import { startQualityEngine } from './quality';
import { startLiveEngine } from './live';
import { hasVideoActions, startVideoActionsEngine } from './videoActions';

function startVideoFeatures(): () => void {
  const { player, stop } = trackPlayer(() => (
    config.video.autoHD || config.video.skipAd || config.video.skipShop ||
    config.video.skipLive || hasVideoActions()
  ));
  const stopSkip = startSkipEngine(player);
  const stopQuality = startQualityEngine(player);
  const stopStyles = startVideoActionsEngine();
  return () => {
    stopSkip();
    stopQuality();
    stopStyles();
    stop();
  };
}

export function startFeatures(): () => void {
  const stopVisibility = trackVisibility();
  const stop = isLiveHost(location.hostname) ? startLiveEngine() : startVideoFeatures();
  return () => {
    stop();
    stopVisibility();
  };
}
