/**
 * Mentions d'un contenu copié dans un autre projet (import dans l'éditeur, collecte
 * depuis le lecteur).
 *
 * Une copie donne de nouveaux identifiants aux notions : sans correction, les mentions
 * garderaient les anciens et s'afficheraient toutes comme « supprimées ».
 *
 * La copie se fait en deux temps, car deux notions peuvent se mentionner l'une l'autre et
 * les nouveaux identifiants ne sont connus qu'après création :
 *   1. création avec `contentToCreate` : seules restent les mentions déjà valides à
 *      destination, les autres sont en texte. Une copie interrompue reste donc lisible ;
 *   2. `linkMentions`, une fois tout créé : les notions copiées ensemble sont reliées.
 */
import { structureService } from '@/services/structureService';
import { notionNamesFromStructure, retargetNotionMentions } from './notionMentions';

type ContentField = 'notion_content' | 'part_intro';

export function createMentionCopier(
    projectName: string,
    destination: Parameters<typeof notionNamesFromStructure>[0],
) {
    const alreadyThere = notionNamesFromStructure(destination);
    const copyIds = new Map<string, string>();
    const written: { id: string; field: ContentField; source: string }[] = [];

    const keepIfThere = (notionId: string) => (alreadyThere.has(notionId) ? notionId : null);

    return {
        contentToCreate: (source: string | null | undefined) => retargetNotionMentions(source, keepIfThere),

        /** Déclare un granule créé ; `sourceNotionId` est l'identifiant d'origine d'une notion. */
        created(id: string, field: ContentField, source: string | null | undefined, sourceNotionId?: string) {
            if (sourceNotionId) copyIds.set(sourceNotionId, id);
            if (source) written.push({ id, field, source });
        },

        /**
         * Écrit les mentions définitives, dans les seuls contenus qui mentionnent une notion
         * copiée en même temps. Un échec n'annule pas la copie ; renvoie false si des mentions sont restées en texte.
         */
        async linkMentions(): Promise<boolean> {
            let allLinked = true;
            for (const { id, field, source } of written) {
                const content = retargetNotionMentions(source, (notionId) => copyIds.get(notionId) ?? keepIfThere(notionId));
                if (content === retargetNotionMentions(source, keepIfThere)) continue;
                try {
                    await structureService.updateGranuleById(projectName, id, { [field]: content });
                } catch (err) {
                    console.error('Mentions du contenu copié non reliées :', err);
                    allLinked = false;
                }
            }
            return allLinked;
        },
    };
}

export const MENTIONS_LEFT_AS_TEXT = 'Le contenu est copié, mais certaines mentions sont restées en simple texte.';
