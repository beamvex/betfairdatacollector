import { RaceLink, ProcessedRaceLink } from './types';
import { formatInTimeZone } from 'date-fns-tz';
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

    // Get current time in London timezone
    const now = new Date();
    const londonTime = formatInTimeZone(now, 'Europe/London', 'HH:mm');
    const [currentHours, currentMinutes] = londonTime.split(':').map(Number);

    // Create race time in London timezone, treating the hours/minutes as London time
    const today = new Date();
    const raceDate = set(today, {
      hours: hours - (today.getTimezoneOffset() - (-60)) / 60, // Convert London time to local time
      minutes,
      seconds: 0,
      milliseconds: 0
    });

    // If race time is earlier than current time in London, it must be tomorrow
    if (hours < currentHours || (hours === currentHours && minutes <= currentMinutes)) {
      processedLinks.push({
        ...link,
        timestamp: addDays(raceDate, 1).toISOString()
      });
    } else {
      processedLinks.push({
        ...link,
        timestamp: raceDate.toISOString()
      });
    }
  };
  return processedLinks;
}
