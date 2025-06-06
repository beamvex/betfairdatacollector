import { RaceLink, ProcessedRaceLink } from './types';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import { set, addDays } from 'date-fns';

export function processDatesToLocalTZ(raceLinks: RaceLink[]) {
  const processedLinks: ProcessedRaceLink[] = [];
  for (const link of raceLinks) {
    if (!link.text || !link.href) continue;

    // Extract time from text (e.g., "16:34 Romford")
    const timeMatch = link.text.match(/^(\d{2}:\d{2})/);
    if (!timeMatch) continue;

    const timeStr = timeMatch[1];
    const [hours, minutes] = timeStr.split(':').map(Number);

    // Validate hours and minutes
    if (
      isNaN(hours) || isNaN(minutes) ||
      hours < 0 || hours > 23 ||
      minutes < 0 || minutes > 59
    ) {
      continue;
    }

    // Get current UTC time and convert to London time
    const now = new Date();
    const timeZone = 'Europe/London';
    const nowLondon = toZonedTime(now, timeZone);

    // Create race time in London timezone for today
    const raceLondon = set(nowLondon, {
      hours,
      minutes,
      seconds: 0,
      milliseconds: 0
    });

    // If race time is less than or equal to now, it must be tomorrow
    if (raceLondon <= nowLondon) {
      const tomorrowLondon = addDays(raceLondon, 1);
      processedLinks.push({
        ...link,
        timestamp: tomorrowLondon.toISOString()
      });
    } else {
      processedLinks.push({
        ...link,
        timestamp: raceLondon.toISOString()
      });
    }
  };
  return processedLinks;
}
