// key = the value of the Kryje API's `Cities` enum. label = form after "në"; from = form after "nga".
// lat/lng are approximate town centres, used only to prefer nearby masters.
const row = (key, country, label, from, lat, lng, weight) => ({ key, country, label, from, lat, lng, weight });

export const CITIES = [
  row('Prishtina', 'KS', 'Prishtinë', 'Prishtina', 42.66, 21.16, 10),
  row('Prizeren', 'KS', 'Prizren', 'Prizreni', 42.21, 20.74, 6),
  row('Ferizaj', 'KS', 'Ferizaj', 'Ferizaji', 42.37, 21.15, 5),
  row('Peja', 'KS', 'Pejë', 'Peja', 42.66, 20.29, 5),
  row('Gjakove', 'KS', 'Gjakovë', 'Gjakova', 42.38, 20.43, 4),
  row('Mitrovica', 'KS', 'Mitrovicë', 'Mitrovica', 42.89, 20.87, 4),
  row('Drenas', 'KS', 'Drenas', 'Drenasi', 42.63, 20.89, 2),
  row('Lipjan', 'KS', 'Lipjan', 'Lipjani', 42.52, 21.13, 2),
  row('Vushtrri', 'KS', 'Vushtrri', 'Vushtrria', 42.82, 20.97, 3),
  row('Gjilan', 'KS', 'Gjilan', 'Gjilani', 42.46, 21.47, 4),
  row('Podujev', 'KS', 'Podujevë', 'Podujeva', 42.91, 21.19, 3),
  row('Suharek', 'KS', 'Suharekë', 'Suhareka', 42.36, 20.83, 2),
  row('Rahovec', 'KS', 'Rahovec', 'Rahoveci', 42.4, 20.65, 2),
  row('FusheKosove', 'KS', 'Fushë Kosovë', 'Fushë Kosova', 42.64, 21.1, 4),
  row('Malisheve', 'KS', 'Malishevë', 'Malisheva', 42.48, 20.74, 2),
  row('Tirane', 'AL', 'Tiranë', 'Tirana', 41.33, 19.82, 9),
  row('Durres', 'AL', 'Durrës', 'Durrësi', 41.32, 19.45, 5),
  row('Elbasan', 'AL', 'Elbasan', 'Elbasani', 41.11, 20.08, 3),
  row('Shkoder', 'AL', 'Shkodër', 'Shkodra', 42.07, 19.51, 3),
  row('Vlore', 'AL', 'Vlorë', 'Vlora', 40.47, 19.49, 3),
  row('Fier', 'AL', 'Fier', 'Fieri', 40.72, 19.56, 3),
  row('Korce', 'AL', 'Korçë', 'Korça', 40.62, 20.78, 2),
  row('Berat', 'AL', 'Berat', 'Berati', 40.71, 19.95, 2),
  row('Lezhe', 'AL', 'Lezhë', 'Lezha', 41.78, 19.64, 2),
  row('Lushnje', 'AL', 'Lushnjë', 'Lushnja', 40.94, 19.7, 2),
];

export const cityByKey = new Map(CITIES.map((c) => [c.key, c]));

/** Straight-line distance in km. */
export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371;
}
