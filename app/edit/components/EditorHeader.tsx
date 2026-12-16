import { PAGES } from '@/lib/routes';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    Home, ChevronRight, Eye, Share2, Save, Menu,
    CloudOff, AlertCircle, Loader2, RefreshCw, CircleDot, CheckCircle2,
} from 'lucide-react';
import RichTooltip from '@/components/UI/RichTooltip';
import { TactileButton } from '@/components/UI/TactileButton';
import { ProjectPresenceIndicator } from '@/components/Editor/CollaborativeCursors';
import { DiscoveryTooltip } from '@/components/Onboarding/DiscoveryTooltip';
import type { UserPresence } from '@/hooks/useSynapseSync';
import type { ProjectMember } from '@/hooks/useRealtimeSync';
import type { SyncStatus } from '@/hooks/useCollaborativeEditor';

/** « à l'instant », « il y a 3 min », « il y a 2 h ». */
function formatSince(timestamp: number, now: number): string {
    const minutes = Math.floor((now - timestamp) / 60000);
    if (minutes < 1) return "à l'instant";
    if (minutes < 60) return `il y a ${minutes} min`;
    return `il y a ${Math.floor(minutes / 60)} h`;
}

const STATUS_STYLE: Record<SyncStatus, { icon: React.ReactNode; className: string }> = {
    offline: { icon: <CloudOff className="w-3.5 h-3.5" />, className: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-900/30' },
    error: { icon: <AlertCircle className="w-3.5 h-3.5" />, className: 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-900/30' },
    saving: { icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, className: 'text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-gray-800' },
    reconnecting: { icon: <RefreshCw className="w-3.5 h-3.5 animate-spin" />, className: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-900/30' },
    unsaved: { icon: <CircleDot className="w-3.5 h-3.5" />, className: 'text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-gray-800' },
    saved: { icon: <CheckCircle2 className="w-3.5 h-3.5" />, className: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-900/30' },
};

interface SyncStatusIndicatorProps {
    status: SyncStatus;
    lastSavedAt: number | null;
    saveError?: string | null;
    onRetrySave?: () => void;
    onReconnect?: () => void;
}

/** État d'enregistrement et de synchronisation du granule ouvert. */
export function SyncStatusIndicator({ status, lastSavedAt, saveError, onRetrySave, onReconnect }: SyncStatusIndicatorProps) {
    // Rafraîchir « il y a X min » toutes les 30 s
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (status !== 'saved' || !lastSavedAt) return;
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(timer);
    }, [status, lastSavedAt]);

    const label: Record<SyncStatus, string> = {
        offline: 'Hors ligne',
        error: "Échec de l'enregistrement",
        saving: 'Enregistrement…',
        reconnecting: 'Reconnexion…',
        unsaved: 'Non enregistré',
        saved: lastSavedAt ? `Enregistré ${formatSince(lastSavedAt, now)}` : 'À jour',
    };
    const detail: Record<SyncStatus, string> = {
        offline: 'Vos modifications sont conservées dans cet onglet et seront enregistrées au retour du réseau.',
        error: saveError || "Le dernier enregistrement n'a pas abouti.",
        saving: 'Vos modifications sont en cours d’enregistrement.',
        reconnecting: 'Connexion au serveur de collaboration en cours. Vous pouvez continuer à écrire.',
        unsaved: 'Enregistrement automatique après quelques secondes sans saisie (Ctrl+S pour enregistrer).',
        saved: 'Toutes les modifications sont enregistrées.',
    };
    const action =
        status === 'error' && onRetrySave ? { text: 'Réessayer', run: onRetrySave }
        : status === 'reconnecting' && onReconnect ? { text: 'Reconnecter', run: onReconnect }
        : null;
    const { icon, className } = STATUS_STYLE[status];

    return (
        <div
            role="status"
            aria-live="polite"
            data-sync-status={status}
            title={status === 'saved' ? `${label.saved}. ${detail.saved}` : detail[status]}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${className}`}
        >
            {icon}
            {/* État normal (tout enregistré) : icône seule pour laisser la place au fil d'Ariane ;
                le texte reste au survol et pour les lecteurs d'écran */}
            <span className={status === 'saved' ? 'sr-only' : ''}>{label[status]}</span>
            {action && (
                <button
                    type="button"
                    onClick={action.run}
                    className="ml-1 underline underline-offset-2 font-semibold hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
                >
                    {action.text}
                </button>
            )}
        </div>
    );
}

interface EditorHeaderProps {
    projectData: any;
    currentContext: any;
    t: any;
    hasUnsavedChanges: boolean;
    onSave: (isAuto?: boolean) => void;
    onShare: () => void;
    onPreview: () => void;
    isSaving: boolean;
    connectedUsers: UserPresence[];
    localClientId: number | null;
    authUser: any;
    projectName: string;
    connectionStatus?: 'connecting' | 'connected' | 'disconnected' | 'error';
    onReconnect?: () => void;
    onToggleMobileTOC?: () => void;
    isMindMapOpen?: boolean;
    onToggleMindMap?: () => void;
    onUserClick?: (user: UserPresence) => void;
    // Project-level presence (Ably)
    projectMembers?: ProjectMember[];
    onProjectMemberClick?: (member: ProjectMember) => void;
    /** Mode iframe Moodle : pas de navigation hors /embed */
    isEmbedded?: boolean;
    /** État d'enregistrement et de synchronisation (absent en mode démo). */
    syncStatus?: SyncStatus;
    lastSavedAt?: number | null;
    saveError?: string | null;
    onRetrySave?: () => void;
}

const EditorHeader: React.FC<EditorHeaderProps> = ({
    projectData,
    currentContext,
    t,
    hasUnsavedChanges,
    onSave,
    onShare,
    onPreview,
    isSaving,
    connectedUsers,
    localClientId,
    authUser,
    projectName,
    connectionStatus,
    onReconnect,
    onToggleMobileTOC,
    isMindMapOpen,
    onToggleMindMap,
    onUserClick,
    projectMembers = [],
    onProjectMemberClick,
    isEmbedded = false,
    syncStatus,
    lastSavedAt = null,
    saveError,
    onRetrySave,
}) => {
    const currentGranuleId = currentContext?.type === 'notion'
        ? `notion-${currentContext?.notion?.notion_id || ''}`
        : currentContext?.type === 'part'
            ? `part-${currentContext?.part?.part_id || ''}`
            : '';

    return (
        <div className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between px-4 h-16 shrink-0 z-30 transition-colors">
            <div className="flex items-center gap-4 min-w-0 flex-1">
                <TactileButton
                    variant="ghost"
                    onClick={onToggleMobileTOC}
                    className="lg:hidden p-2 text-gray-600 dark:text-gray-400 hover:text-[#99334C] dark:hover:text-[#ff9daf]"
                >
                    <Menu className="w-5 h-5" />
                </TactileButton>

                {!isEmbedded && (
                    <RichTooltip title="Accueil" description="Retourner à la gestion de vos projets." shortcut="Alt+H">
                        <Link
                            href={PAGES.editHome}
                            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors text-gray-600 dark:text-gray-400 hover:text-[#99334C] dark:hover:text-[#ff9daf]"
                        >
                            <Home className="w-5 h-5" />
                        </Link>
                    </RichTooltip>
                )}

                <div className="flex flex-col min-w-0 max-w-50">
                    <h1 className="text-base font-bold text-gray-900 dark:text-white border-l pl-4 border-gray-200 dark:border-gray-700 truncate">
                        {projectData?.pr_name || projectName}
                    </h1>
                    {projectData && projectData.owner_id !== authUser?.user_id && (
                        <div className="pl-4 flex items-center gap-2 truncate">
                            <span className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-bold uppercase tracking-tighter">Projet Partagé</span>
                            {projectData.owner && (
                                <span className="text-[10px] text-gray-400 italic">
                                    Propriétaire : {projectData.owner.firstname} {projectData.owner.lastname}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {currentContext && (
                    <div className="hidden md:flex items-center gap-2 text-[10px] text-gray-400 dark:text-gray-500 ml-5 pl-5 border-l border-gray-100 dark:border-gray-700 min-w-0 flex-1 truncate">
                        {currentContext.type === 'notion' ? (
                            <>
                                <span className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors uppercase text-[9px] font-bold tracking-wider shrink-0">{currentContext.partTitle}</span>
                                <ChevronRight className="w-3 h-3 text-gray-300 dark:text-gray-600 shrink-0" />
                                <span className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors uppercase text-[9px] font-bold tracking-wider shrink-0">{currentContext.chapterTitle}</span>
                                <ChevronRight className="w-3 h-3 text-gray-300 dark:text-gray-600 shrink-0" />
                                <span className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors uppercase text-[9px] font-bold tracking-wider shrink-0">{currentContext.paraName}</span>
                                <ChevronRight className="w-3 h-3 text-gray-300 dark:text-gray-600 shrink-0" />
                                <span className="font-bold text-[#99334C] dark:text-[#ff9daf] truncate">{currentContext.notionName}</span>
                            </>
                        ) : (
                            <>
                                <span className="uppercase text-[9px] font-bold tracking-wider shrink-0">{t('part')}</span>
                                <ChevronRight className="w-3 h-3 text-gray-300 dark:text-gray-600 shrink-0" />
                                <span className="font-bold text-[#99334C] dark:text-[#ff9daf] truncate">{currentContext.partTitle}</span>
                                <span className="ml-1 text-gray-400 font-normal dark:text-gray-500 shrink-0">(Intro)</span>
                            </>
                        )}
                    </div>
                )}
            </div>

            <div className="flex items-center gap-2 ml-4 shrink-0">
                {!isEmbedded && (
                    <>
                        <RichTooltip title="Aperçu" description="Visualiser le projet tel qu'il sera publié." shortcut="Alt+P">
                            <TactileButton
                                variant="ghost"
                                onClick={onPreview}
                                className="p-2 text-gray-500 hover:text-[#99334C] hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-all"
                            >
                                <Eye className="w-5 h-5" />
                            </TactileButton>
                        </RichTooltip>

                        <DiscoveryTooltip featureId="collaboration-share" title="Collaboration temps réel" description="Invitez des coauteurs pour éditer simultanément. Chaque collaborateur a un curseur coloré visible en direct." placement="bottom">
                            <RichTooltip title="Partager" description="Inviter des collaborateurs ou publier sur la marketplace.">
                                <TactileButton
                                    id="share-button"
                                    variant="ghost"
                                    onClick={onShare}
                                    className="p-2 text-gray-500 hover:text-[#99334C] hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-all"
                                >
                                    <Share2 className="w-5 h-5" />
                                </TactileButton>
                            </RichTooltip>
                        </DiscoveryTooltip>
                    </>
                )}

                <div className="ml-2 pl-4 border-l border-gray-100 dark:border-gray-800 flex items-center gap-3">
                    <ProjectPresenceIndicator
                        projectMembers={projectMembers}
                        connectedUsers={connectedUsers}
                        currentUserId={authUser?.user_id || ''}
                        currentGranuleId={currentGranuleId}
                        onMemberClick={onProjectMemberClick}
                    />
                </div>

                {syncStatus && currentContext && (
                    <SyncStatusIndicator
                        status={syncStatus}
                        lastSavedAt={lastSavedAt}
                        saveError={saveError}
                        onRetrySave={onRetrySave}
                        onReconnect={onReconnect}
                    />
                )}

                <RichTooltip title="Enregistrer" description="Sauvegarder manuellement vos modifications." shortcut="Ctrl+S">
                    <TactileButton
                        variant="ghost"
                        onClick={() => onSave(false)}
                        disabled={isSaving}
                        isLoading={isSaving}
                        className="p-2 text-gray-500 hover:text-[#99334C] hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-all"
                    >
                        {!isSaving && <Save className="w-5 h-5" />}
                    </TactileButton>
                </RichTooltip>
            </div>
        </div>
    );
};

export default EditorHeader;
