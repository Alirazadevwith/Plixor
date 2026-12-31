export const examEndTime = (start, minutes) => {
  const startMs = new Date(start).getTime();
  const duration = parseInt(minutes, 10);
  if (Number.isNaN(startMs) || !(duration > 0)) return null;
  return new Date(startMs + duration * 60000);
};

export const toLocalInput = (date) => {
  if (!date) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
