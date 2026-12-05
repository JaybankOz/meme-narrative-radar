function formatMoney(value) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) {
    return "n/a";
  }

  const amount = Number(value);
  const digits = amount === 0 ? 0 : Math.abs(amount) >= 100 ? 0 : Math.abs(amount) >= 1 ? 2 : 6;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(amount);
}

function formatPercent(value, showSign = true) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) {
    return "n/a";
  }

  const percent = Number(value);
  const sign = showSign && percent > 0 ? "+" : "";
  return `${sign}${percent.toFixed(1)}%`;
}

function formatAge(minutes) {
  if (minutes === null || minutes === undefined || minutes === "" || !Number.isFinite(Number(minutes))) {
    return "n/a";
  }

  const totalMinutes = Math.max(0, Math.floor(Number(minutes)));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const remainingMinutes = totalMinutes % 60;

  if (days > 0) {
    return remainingMinutes > 0
      ? `${days}d ${hours}h ${remainingMinutes}m`
      : hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }

  if (hours > 0) {
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
  }

  return `${totalMinutes}m`;
}
