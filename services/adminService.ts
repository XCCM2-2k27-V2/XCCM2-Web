// services/adminService.ts
import { authenticatedFetch } from '@/lib/apiHelper';
import { API_ROUTES, apiUrl } from '@/lib/routes';


class AdminService {
    /**
     * Récupère les statistiques globales de l'admin
     */
    async getStats() {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.admin.stats));

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la récupération des statistiques');
        }

        const data = await response.json();
        // Normalize: guarantee { global: {}, recentUsers: [], recentProjects: [] }
        const d = data.data ?? {};
        return {
            global: d.global ?? {},
            recentUsers: Array.isArray(d.recentUsers) ? d.recentUsers : [],
            recentProjects: Array.isArray(d.recentProjects) ? d.recentProjects : [],
            ...d,
        };
    }

    /**
     * Récupère tous les projets de la plateforme
     */
    async getAllProjects() {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.admin.projects));

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la récupération des projets');
        }

        const data = await response.json();
        const raw = data.data?.projects ?? data.data ?? [];
        return Array.isArray(raw) ? raw : [];
    }

    /**
     * Récupère les paramètres système
     */
    async getSettings() {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.admin.settings));

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la récupération des paramètres');
        }

        const data = await response.json();
        return data.data;
    }

    /**
     * Enregistre les paramètres système
     */
    async saveSettings(settings: any) {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.admin.settings), {
            method: 'PUT',
            body: JSON.stringify(settings),
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la sauvegarde');
        }

        const data = await response.json();
        const raw = data.data?.users ?? data.data ?? [];
        return Array.isArray(raw) ? raw : [];
    }

    /**
     * Récupère tous les templates (Admin)
     */
    async getAllTemplates() {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.templates.list));
        if (!response.ok) throw new Error('Erreur templates');
        const data = await response.json();
        return data.data.templates || [];
    }

    /**
     * Récupère tous les items de la marketplace (Admin)
     */
    async getMarketplaceItems() {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.marketplace.list));
        if (!response.ok) throw new Error('Erreur marketplace');
        const data = await response.json();
        return data.data || [];
    }

    /**
     * Récupère tous les utilisateurs (Admin)
     */
    async getAllUsers() {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.users.list));
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la récupération des utilisateurs');
        }
        const data = await response.json();
        return data.data;
    }

    /**
     * Supprime un utilisateur (Admin)
     */
    async deleteUser(userId: string) {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.users.detail(userId)), {
            method: 'DELETE',
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la suppression');
        }
    }

    /**
     * Supprime un template (créateur ou admin)
     */
    async deleteTemplate(templateId: string) {
        const response = await authenticatedFetch(
            apiUrl(API_ROUTES.templates.detail(templateId)),
            { method: 'DELETE' }
        );
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la suppression du modèle');
        }
    }

    /**
     * Met à jour les métadonnées d'un template
     */
    async updateTemplate(
        templateId: string,
        data: { template_name?: string; description?: string; category?: string; is_public?: boolean }
    ) {
        const response = await authenticatedFetch(
            apiUrl(API_ROUTES.templates.detail(templateId)),
            {
                method: 'PATCH',
                body: JSON.stringify(data),
            }
        );
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Erreur lors de la mise à jour du modèle');
        }
        return response.json();
    }

    /**
     * Met à jour le rôle d'un utilisateur (Admin)
     */
    async updateUserRole(userId: string, role: string) {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.users.detail(userId)), {
            method: 'PATCH',
            body: JSON.stringify({ role }),
        });
        if (!response.ok) {
            throw new Error('Erreur lors de la mise à jour du rôle');
        }
    }
}

export const adminService = new AdminService();
