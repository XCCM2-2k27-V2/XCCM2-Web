import { authenticatedFetch } from '@/lib/apiHelper';

import { API_ROUTES, apiUrl } from '@/lib/routes';

export const templateService = {
    /**
     * Convertit un projet en template
     */
    async convertProjectToTemplate(projectName: string, data: {
        template_name: string;
        description?: string;
        category?: string;
        is_public?: boolean;
    }) {
        try {
            const response = await authenticatedFetch(
                apiUrl(API_ROUTES.projects.convertToTemplate(projectName)),
                {
                    method: 'POST',
                    body: JSON.stringify(data)
                }
            );

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || `Erreur lors de la création du template (${response.status})`);
            }

            return await response.json();
        } catch (error: any) {
            console.error('Error in convertProjectToTemplate:', error);
            throw error;
        }
    },

    /**
     * Récupère la liste des templates
     */
    async getTemplates() {
        try {
            const response = await authenticatedFetch(apiUrl(API_ROUTES.templates.list), {
                method: 'GET'
            });

            if (!response.ok) {
                throw new Error('Erreur lors de la récupération des templates');
            }

            const result = await response.json();
            return result.data?.templates || [];
        } catch (error) {
            console.error('Error in getTemplates:', error);
            return [];
        }
    }
};
