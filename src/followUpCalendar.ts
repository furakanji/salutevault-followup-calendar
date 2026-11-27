export interface FollowUpCalendarEvent {
  title: string;
  description: string;
  dueDateISO: string; // YYYY-MM-DD
  location?: string;
  startTime?: string;
  endTime?: string;
  allDay?: boolean;
  timeZone?: string;
}

function parseDateParts(dueDateISO: string): { year: string; month: string; day: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDateISO.trim());
  if (!match) {
    throw new Error(`Data non valida. Formato atteso YYYY-MM-DD, ricevuto: ${dueDateISO}`);
  }
  return { year: match[1], month: match[2], day: match[3] };
}

function foldLine(line: string): string {
  const MAX_LEN = 75;
  if (line.length <= MAX_LEN) return line;

  const parts: string[] = [];
  let remaining = line;

  while (remaining.length > MAX_LEN) {
    parts.push(remaining.slice(0, MAX_LEN));
    remaining = ' ' + remaining.slice(MAX_LEN);
  }
  if (remaining.length > 0) {
    parts.push(remaining);
  }

  return parts.join('\r\n');
}

function escapeICS(str: string): string {
  return (str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function generateICSContent(event: FollowUpCalendarEvent): string {
  const { year, month, day } = parseDateParts(event.dueDateISO);
  const cleanDate = `${year}${month}${day}`;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const randomSuffix = Math.random().toString(36).slice(2, 9);
  const uid = `phr-followup-${cleanDate}-${randomSuffix}@salutevault.it`;
  const tz = event.timeZone || 'Europe/Rome';

  const startTime = (event.startTime || '09:00').replace(':', '') + '00';
  const endTime = (event.endTime || '09:30').replace(':', '') + '00';

  const dateLines = event.allDay
    ? [
        `DTSTART;VALUE=DATE:${cleanDate}`,
        `DTEND;VALUE=DATE:${cleanDate}`
      ]
    : [
        `DTSTART;TZID=${tz}:${cleanDate}T${startTime}`,
        `DTEND;TZID=${tz}:${cleanDate}T${endTime}`
      ];

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SaluteVault PHR//Agente Clinico Proattivo//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    ...dateLines,
    `SUMMARY:${escapeICS(event.title)}`,
    `DESCRIPTION:${escapeICS(event.description)}`,
    event.location ? `LOCATION:${escapeICS(event.location)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-P7D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS('Promemoria visita/esame tra 7 giorni: ' + event.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  return rawLines
    .filter(Boolean)
    .map(foldLine)
    .join('\r\n');
}

export function downloadFollowUpICS(event: FollowUpCalendarEvent): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    console.warn('downloadFollowUpICS deve essere eseguito nel browser.');
    return;
  }

  const icsContent = generateICSContent(event);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `promemoria-medico-${event.dueDateISO}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function createGoogleCalendarUrl(event: FollowUpCalendarEvent): string {
  const { year, month, day } = parseDateParts(event.dueDateISO);
  const cleanDate = `${year}${month}${day}`;

  let datesParam: string;
  if (event.allDay) {
    const nextDay = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + 1));
    const nextCleanDate = nextDay.toISOString().slice(0, 10).replace(/-/g, '');
    datesParam = `${cleanDate}/${nextCleanDate}`;
  } else {
    const startTime = (event.startTime || '09:00').replace(':', '') + '00';
    const endTime = (event.endTime || '09:30').replace(':', '') + '00';
    datesParam = `${cleanDate}T${startTime}/${cleanDate}T${endTime}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    details: event.description,
    dates: datesParam,
    ...(event.location ? { location: event.location } : {}),
    ...(event.timeZone ? { ctz: event.timeZone } : { ctz: 'Europe/Rome' })
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function createOutlookWebUrl(event: FollowUpCalendarEvent): string {
  const { year, month, day } = parseDateParts(event.dueDateISO);

  let startIso: string;
  let endIso: string;

  if (event.allDay) {
    startIso = `${year}-${month}-${day}`;
    endIso = `${year}-${month}-${day}`;
  } else {
    const startTime = event.startTime || '09:00';
    const endTime = event.endTime || '09:30';
    startIso = `${year}-${month}-${day}T${startTime}:00`;
    endIso = `${year}-${month}-${day}T${endTime}:00`;
  }

  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    body: event.description,
    startdt: startIso,
    enddt: endIso,
    allday: event.allDay ? 'true' : 'false',
    ...(event.location ? { location: event.location } : {})
  });

  return `https://outlook.live.com/calendar/0/action/compose?${params.toString()}`;
}

export function createOffice365Url(event: FollowUpCalendarEvent): string {
  const base = createOutlookWebUrl(event);
  return base.replace('outlook.live.com/calendar/0', 'outlook.office.com/calendar');
}
