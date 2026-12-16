import { authService } from './authService';

import { API_ROUTES, apiUrl } from '@/lib/routes';

// Base locale conservée : port par défaut 3002 (différent de API_BASE_URL de '@/lib/routes', port 3001).

export const chatbotService = {
    rephraseNotion: async (
        prName: string,
        partTitle: string,
        chapterTitle: string,
        paraName: string,
        notionName: string,
        style: string,
        content?: string
    ): Promise<{ rephrased_content: string }> => {
        const token = authService.getAuthToken();
        if (!token) throw new Error('Non authentifié');

        const res = await fetch(
            apiUrl(API_ROUTES.projects.notionRephrase(prName, partTitle, chapterTitle, paraName, notionName)),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    style,
                    content, // Optionnel : utilise le contenu local si fourni
                    previewOnly: true
                })
            }
        );

        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.message || 'Erreur lors de la reformulation');
        }

        const data = await res.json();
        return data.data; // { original_content, rephrased_content, preview_only }
    }
};
