import {
  COUNTRIES_BY_ID,
  GROUPS,
  getCountryDisplayName,
} from '../data';
import {formatPopulationMillions} from '../utils/format';

export function buildShortestPathFact(pathIds: readonly string[]): string {
  if (pathIds.length < 2) {
    return 'No connecting path exists in this pool.';
  }
  const names = pathIds.map((id) => {
    const country = COUNTRIES_BY_ID.get(id);
    return country ? getCountryDisplayName(country) : id;
  });
  return `Shortest path (${pathIds.length - 1} ${pathIds.length - 1 === 1 ? 'step' : 'steps'}): ${names.join(' -> ')}.`;
}

export function buildCountryBordersFact(countryId: string): string {
  const country = COUNTRIES_BY_ID.get(countryId);
  if (!country) {
    return 'Every country in Borderline has at least one land border.';
  }
  const name = getCountryDisplayName(country);
  const borderNames = country.b
    .map((id) => COUNTRIES_BY_ID.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .map(getCountryDisplayName);

  if (borderNames.length === 0) {
    return `${name}'s capital is ${country.cap} (population ${formatPopulationMillions(country.pop)}).`;
  }
  const preview = borderNames.slice(0, 4).join(', ');
  const extra =
    borderNames.length > 4 ? ` and ${borderNames.length - 4} more` : '';
  return `${name} borders ${borderNames.length} ${borderNames.length === 1 ? 'country' : 'countries'}: ${preview}${extra}.`;
}

export function buildCountryFact(countryId: string): string {
  const country = COUNTRIES_BY_ID.get(countryId);
  if (!country) {
    return 'Borderline includes countries from six continents.';
  }
  const name = getCountryDisplayName(country);
  const orgLabels = Object.values(GROUPS.organization)
    .filter((org) => org.members.includes(countryId))
    .map((org) => org.label);

  if (orgLabels.length > 0) {
    return `${name}'s capital is ${country.cap}, and it is a member of ${orgLabels.slice(0, 2).join(' and ')}.`;
  }

  return `${name}'s capital is ${country.cap}, with a population of about ${formatPopulationMillions(country.pop)}.`;
}
