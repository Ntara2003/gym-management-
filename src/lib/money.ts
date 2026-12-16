export function formatZar(cents: number, includeDecimals = false): string {
  const rands = cents / 100;
  const formatted = new Intl.NumberFormat("en-ZA", {
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  }).format(rands);
  // en-ZA uses narrow/regular spaces; normalize to standard space after 'R'
  return `R${formatted.replace(/\u00a0/g, " ")}`;
}