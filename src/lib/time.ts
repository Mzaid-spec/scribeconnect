export const isPast = (iso: string) => new Date(iso).getTime() <= Date.now();

export const isWithinDays = (iso: string, days: number) =>
  !isPast(iso) && new Date(iso).getTime() - Date.now() < days * 86_400_000;