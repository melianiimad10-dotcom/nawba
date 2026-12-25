import { FEATURE_GROUPS, FEATURES, guideCopy, guideTexts } from '.';
import { frCore } from '../i18n/messages/fr.core';

/** Text of docs/FONCTIONNALITES.md. A test fails when the file is out of date. */
export function featuresMarkdown(): string {
  const { groups } = guideCopy.fr;
  const parts = [
    '# Toutes les fonctions de Nawba',
    '',
    `${FEATURES.length} fonctions. Ce document est produit à partir de la page « Guide » de l'application`,
    '(`apps/web/lib/guide`) : modifiez les textes là-bas.',
  ];
  for (const group of FEATURE_GROUPS) {
    parts.push('', `## ${groups[group]}`);
    for (const { id, href, roles } of FEATURES.filter((item) => item.group === group)) {
      const { name, what, how, limit } = guideTexts.fr[id];
      const people =
        roles.length === 6 ? 'tout le monde' : roles.map((role) => frCore.roles[role]).join(', ');
      parts.push('', `### ${name}`, '', what, '');
      parts.push(...how.map((step, index) => `${index + 1}. ${step}`), '');
      if (limit) parts.push(`**À savoir :** ${limit}`, '');
      parts.push(`Pour : ${people}.${href ? ` Page \`${href}\`.` : ''}`);
    }
  }
  return `${parts.join('\n')}\n`;
}
