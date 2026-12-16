"use client";

import { PAGES } from '@/lib/routes';
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, AlertCircle } from "lucide-react";
import InviteResponseCard from "@/components/InviteResponseCard";
import { invitationService } from "@/services/invitationService";

type Props = {
  params: Promise<{ id: string }>;
};

// Erreur de page : soit une situation connue (traduite à l'affichage, donc toujours dans
// la langue courante), soit le message renvoyé par le service ou l'API, affiché tel quel.
type PageError =
  | { key: "alreadyAccepted" | "alreadyDeclined" | "notFound" }
  | { message: string };

export default function InvitationPage({ params }: Props) {
  const router = useRouter();
  const t = useTranslations("invitation");
  const resolvedParams = use(params);
  const token = resolvedParams.id;

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<PageError | null>(null);
  const [invitationData, setInvitationData] = useState<{
    projectName: string;
    inviterName: string;
    recipientName: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    async function loadInvitation() {
      try {
        setIsLoading(true);
        setError(null);

        const data = await invitationService.getInvitationByToken(token);

        // Vérifier le statut
        if (data.status !== 'Pending') {
          if (data.status === 'Accepted') {
            setError({ key: 'alreadyAccepted' });
          } else if (data.status === 'Rejected') {
            setError({ key: 'alreadyDeclined' });
          }
          return;
        }

        setInvitationData({
          projectName: data.projectName,
          inviterName: data.inviterName,
          recipientName: data.recipientName,
          status: data.status,
        });
      } catch (err: any) {
        console.error('Erreur chargement invitation:', err);
        setError(err.message ? { message: err.message } : { key: 'notFound' });
      } finally {
        setIsLoading(false);
      }
    }

    loadInvitation();
  }, [token]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center py-12">
        <div className="text-center" role="status">
          <Loader2 className="w-12 h-12 text-[#99334C] animate-spin mx-auto mb-4" aria-hidden="true" />
          <p className="text-gray-600">{t('loading')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    const errorText = "key" in error ? t(error.key) : error.message;
    return (
      <div className="min-h-screen bg-gray-50 py-12">
        <div className="max-w-2xl mx-auto px-6">
          <div className="bg-white rounded-lg border border-red-200 shadow-sm p-8" role="alert">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-6 h-6 text-red-600" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-gray-900 mb-2">
                  {t('invalidTitle')}
                </h2>
                <p className="text-gray-600 mb-4">{errorText}</p>
                <button
                  onClick={() => router.push(PAGES.editHome)}
                  className="px-4 py-2 bg-[#99334C] text-white rounded-lg hover:bg-[#7a283d] transition-all font-medium"
                >
                  {t('backHome')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!invitationData) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-2xl mx-auto px-6">
        {/* Header */}
        <div className="mb-6 text-center">
          <h2 className="text-xl font-semibold text-gray-900">{t('heading')}</h2>
          <p className="text-sm text-gray-500">
            {t('subtitle')}
          </p>
        </div>

        {/* Invitation Card */}
        <InviteResponseCard
          projectName={invitationData.projectName}
          inviterName={invitationData.inviterName}
          recipientName={invitationData.recipientName}
          token={token}
        />

        {/* Footer */}
        <div className="mt-6 text-center text-xs text-gray-400">
          {t('footer')}
        </div>
      </div>
    </div>
  );
}