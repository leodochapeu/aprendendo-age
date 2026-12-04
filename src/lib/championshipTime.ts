/** Horário de Brasília. As datas do campeonato são gravadas e exibidas neste fuso. */
export const CHAMPIONSHIP_TIME_ZONE = "America/Sao_Paulo";

export function championshipDayKey(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CHAMPIONSHIP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatChampionshipDateTime(iso: string, locale: string, options?: Intl.DateTimeFormatOptions) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: CHAMPIONSHIP_TIME_ZONE }).format(date);
}
