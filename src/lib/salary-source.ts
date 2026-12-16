import { publicationDateBeforeTitle } from './normalize/dates';

export function parseSalaryPublicationDate(html: string): string | null {
    return publicationDateBeforeTitle(html, 'Índice de salarios');
}
