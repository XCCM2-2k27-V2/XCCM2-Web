"use client";

/**
 * Module 9 — liaison d'un compte XCCM2 existant à une plateforme d'apprentissage.
 *
 * Quand Moodle ou Canvas ouvre XCCM2 avec l'e-mail d'un compte qui existe déjà (créé avec
 * un mot de passe), l'API refuse de l'ouvrir sur la seule foi de l'e-mail et renvoie ici
 * avec une demande signée. Le titulaire, connecté avec son mot de passe, confirme la liaison ;
 * les lancements suivants depuis la plateforme ouvrent directement son compte.
 */
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, Link2, Loader2 } from "lucide-react";
import { API_ROUTES, PAGES, apiUrl, withQuery } from "@/lib/routes";
import { authenticatedFetch } from "@/lib/apiHelper";
import { authService } from "@/services/authService";
import { useAuth } from "@/context/AuthContext";

type LinkRequest = { platform: string; email: string };
type Status = "loading" | "ready" | "linking" | "done" | "error";

function LmsLinkContent() {
  const t = useTranslations("lmsLink");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading } = useAuth();
  const requestToken = searchParams.get("request");

  const [status, setStatus] = useState<Status>("loading");
  const [request, setRequest] = useState<LinkRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!requestToken) {
      setError(t("missing"));
      setStatus("error");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(
          apiUrl(withQuery(API_ROUTES.lmsLink, `request=${encodeURIComponent(requestToken)}`))
        );
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !json?.data) {
          setError(json?.message || t("missing"));
          setStatus("error");
          return;
        }
        setRequest(json.data as LinkRequest);
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : t("missing"));
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestToken, t]);

  const confirm = async () => {
    if (!requestToken) return;
    setStatus("linking");
    try {
      const res = await authenticatedFetch(apiUrl(API_ROUTES.lmsLink), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: requestToken }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || t("errorTitle"));
        setStatus("error");
        return;
      }
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errorTitle"));
      setStatus("error");
    }
  };

  /** Déconnexion puis retour ici après connexion avec le bon compte. */
  const switchAccount = async () => {
    const here = withQuery(PAGES.lmsLink, `request=${encodeURIComponent(requestToken ?? "")}`);
    await authService.logout();
    window.location.assign(withQuery(PAGES.login, `redirect=${encodeURIComponent(here)}`));
  };

  if (status === "loading" || authLoading) {
    return (
      <div className="text-center" role="status">
        <Loader2 className="w-12 h-12 text-[#99334C] animate-spin mx-auto mb-4" aria-hidden="true" />
        <p className="text-gray-600">{t("loading")}</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="bg-white rounded-lg border border-red-200 shadow-sm p-8" role="alert">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-6 h-6 text-red-600" aria-hidden="true" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900 mb-2">{t("errorTitle")}</h1>
            <p className="text-gray-600 mb-4">{error}</p>
            <div className="flex flex-wrap gap-3">
              {request && (
                <button
                  onClick={switchAccount}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all font-medium"
                >
                  {t("logout")}
                </button>
              )}
              <button
                onClick={() => router.push(PAGES.editHome)}
                className="px-4 py-2 bg-[#99334C] text-white rounded-lg hover:bg-[#7a283d] transition-all font-medium"
              >
                {t("backHome")}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "done" && request) {
    return (
      <div className="bg-white rounded-lg border border-green-200 shadow-sm p-8" role="status">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-6 h-6 text-green-600" aria-hidden="true" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900 mb-2">{t("doneTitle")}</h1>
            <p className="text-gray-600">{t("doneBody", { platform: request.platform })}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!request) return null;
  const wrongAccount = !!user?.email && user.email.toLowerCase() !== request.email.toLowerCase();

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-8">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 bg-[#99334C]/10 rounded-full flex items-center justify-center flex-shrink-0">
          <Link2 className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-gray-900 mb-2">{t("title", { platform: request.platform })}</h1>
          <p className="text-gray-600 mb-3">{t("intro", { platform: request.platform, email: request.email })}</p>
          {user?.email && <p className="text-sm text-gray-500 mb-4">{t("loggedAs", { email: user.email })}</p>}
          {wrongAccount && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4" role="alert">
              {t("wrongAccount", { email: request.email })}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {wrongAccount ? (
              <button
                onClick={switchAccount}
                className="px-4 py-2 bg-[#99334C] text-white rounded-lg hover:bg-[#7a283d] transition-all font-medium"
              >
                {t("logout")}
              </button>
            ) : (
              <button
                onClick={confirm}
                disabled={status === "linking"}
                className="px-4 py-2 bg-[#99334C] text-white rounded-lg hover:bg-[#7a283d] transition-all font-medium disabled:opacity-60 inline-flex items-center gap-2"
              >
                {status === "linking" && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {status === "linking" ? t("linking") : t("confirm")}
              </button>
            )}
            <button
              onClick={() => router.push(PAGES.editHome)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all font-medium"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LmsLinkPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-2xl mx-auto px-6">
        <Suspense fallback={null}>
          <LmsLinkContent />
        </Suspense>
      </div>
    </div>
  );
}
