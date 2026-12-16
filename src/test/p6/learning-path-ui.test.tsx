import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor, renderHook, act } from "@testing-library/react";
import { renderWithIntl as render } from "../helpers/renderWithIntl";

const { mockFetch, mockUpdateGranule, mockReview, mockQueue } = vi.hoisted(() => ({
    mockFetch: vi.fn(),
    mockUpdateGranule: vi.fn(),
    mockReview: vi.fn(),
    mockQueue: vi.fn(),
}));

vi.mock("@/lib/apiHelper", () => ({ authenticatedFetch: mockFetch }));
vi.mock("@/services/structureService", () => ({ structureService: { updateGranuleById: mockUpdateGranule } }));
vi.mock("@/services/exerciseService", () => ({
    exerciseService: { reviewSubmission: mockReview, getReviewQueue: mockQueue },
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { isSubmissionPassed } from "@/app/book-reader/hooks/useExerciseProgress";
import { useResumePosition } from "@/app/book-reader/hooks/useResumePosition";
import LearningPathPanel from "@/app/book-reader/components/LearningPathPanel";
import ObjectivesDialog from "@/components/Editor/ObjectivesDialog";
import SubmissionReview from "@/components/Classroom/SubmissionReview";
import ObjectivesBadge from "@/app/book-reader/components/ObjectivesBadge";

const notion = (id: string, name: string) => ({ notion_id: id, notion_name: name, notion_content: "", notion_number: 1 });
const structure: any[] = [{
    part_id: "p1", part_title: "Les bases", part_number: 1,
    objectives: [{ id: "o1", label: "Connaître la capitale" }],
    chapters: [{
        chapter_id: "c1", chapter_title: "Géographie", chapter_number: 1,
        objectives: [{ id: "o2", label: "Lire une carte" }],
        paragraphs: [{ para_id: "pa1", para_name: "Intro", para_number: 1, notions: [notion("n1", "Capitales"), notion("n2", "Cartes")] }],
    }],
}];
const playlist: any[] = [
    { type: "notion", data: notion("n1", "Capitales"), context: { partTitle: "Les bases" } },
    { type: "notion", data: notion("n2", "Cartes"), context: { partTitle: "Les bases" } },
];

beforeEach(() => vi.clearAllMocks());

describe("réussite d'une soumission", () => {
    it("suit passed calculé par l'API, pas « note > 0 »", () => {
        expect(isSubmissionPassed({ score: 2, passed: false } as any)).toBe(false);
        expect(isSubmissionPassed({ score: 6, passed: true } as any)).toBe(true);
        expect(isSubmissionPassed({ score: null, passed: null, status: "PENDING_REVIEW" } as any)).toBe(false);
        // ancienne API sans passed
        expect(isSubmissionPassed({ score: 3 } as any)).toBe(true);
    });
});

describe("reprise de lecture", () => {
    it("lecteur de classe : saute à la dernière notion lue", async () => {
        mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: { position: { notion_id: "n2" } } }) });
        const goToId = vi.fn();
        const { result } = renderHook(() => useResumePosition({ classId: "cls", docId: "doc", playlist, currentIndex: 0, goToId }));
        await waitFor(() => expect(goToId).toHaveBeenCalledWith("n2", "notion"));
        expect(mockFetch.mock.calls[0][0]).toContain("/api/classrooms/cls/reading-position?doc_id=doc");
        await waitFor(() => expect(result.current.resumedNotionName).toBe("Cartes"));
    });

    it("lecteur public : mémorise et restaure via localStorage", async () => {
        const goToId = vi.fn();
        const { rerender } = renderHook(({ i }) => useResumePosition({ classId: null, docId: "doc", playlist, currentIndex: i, goToId }), { initialProps: { i: 0 } });
        rerender({ i: 1 });
        expect(localStorage.getItem("xccm:reader-position:doc")).toBe("n2");
        renderHook(() => useResumePosition({ classId: null, docId: "doc", playlist, currentIndex: 0, goToId }));
        await waitFor(() => expect(goToId).toHaveBeenCalledWith("n2", "notion"));
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("ne déplace pas l'étudiant s'il a déjà navigué", async () => {
        mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: { position: { notion_id: "n2" } } }) });
        const goToId = vi.fn();
        renderHook(() => useResumePosition({ classId: "cls", docId: "doc", playlist, currentIndex: 1, goToId }));
        await act(async () => { await Promise.resolve(); });
        expect(goToId).not.toHaveBeenCalled();
    });
});

describe("repères du parcours dans le lecteur", () => {
    const base = { structure, currentNotionId: "n1", pendingReviewCount: 0, resumedNotionName: null, onDismissResume: vi.fn(), onRestart: vi.fn() };

    it("propose de revoir les notions en échec répété", () => {
        const onGoToNotion = vi.fn();
        render(<LearningPathPanel {...base} onGoToNotion={onGoToNotion}
            progress={{ exercises: [], exercisesToReview: [], notionsToReview: [{ notion_id: "n2", failedExerciseIds: ["e1", "e2"] }] }} />);
        fireEvent.click(screen.getByText("Revoir « Cartes »"));
        expect(onGoToNotion).toHaveBeenCalledWith("n2");
    });

    it("affiche les objectifs de la partie et du chapitre, et les copies en attente", () => {
        render(<LearningPathPanel {...base} pendingReviewCount={2} progress={null} onGoToNotion={vi.fn()} />);
        expect(screen.getByText(/2 exercices en attente de correction/)).toBeInTheDocument();
        fireEvent.click(screen.getByText(/Objectifs de cette section \(2\)/));
        expect(screen.getByText("Connaître la capitale")).toBeInTheDocument();
        expect(screen.getByText("Lire une carte")).toBeInTheDocument();
    });

    it("n'affiche rien quand il n'y a rien à signaler", () => {
        const { container } = render(<LearningPathPanel {...base} structure={[]} progress={null} onGoToNotion={vi.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe("saisie des objectifs", () => {
    it("ajoute un objectif et enregistre la liste complète", async () => {
        mockUpdateGranule.mockResolvedValue({});
        const onSaved = vi.fn();
        render(<ObjectivesDialog isOpen onClose={vi.fn()} projectName="Cours" onSaved={onSaved}
            granule={{ type: "part", id: "p1", title: "Les bases" }} initialObjectives={[{ id: "o1", label: "Connaître la capitale" }]} />);
        fireEvent.change(screen.getByLabelText("Nouvel objectif"), { target: { value: "  Lire une carte " } });
        fireEvent.click(screen.getByText("Ajouter"));
        fireEvent.click(screen.getByText("Enregistrer"));
        await waitFor(() => expect(mockUpdateGranule).toHaveBeenCalled());
        const [project, id, body] = mockUpdateGranule.mock.calls[0];
        expect([project, id]).toEqual(["Cours", "p1"]);
        expect(body.objectives).toHaveLength(2);
        expect(body.objectives[0]).toEqual({ id: "o1", label: "Connaître la capitale" });
        expect(body.objectives[1].label).toBe("Lire une carte");
        expect(onSaved).toHaveBeenCalledWith("part", "p1", body.objectives);
    });
});

describe("correction des copies (enseignant)", () => {
    const copy = {
        id: "s1", exercise_id: "e1", student_id: "u1", answers: { text: "Yaounde" }, score: null, feedback: null,
        submitted_at: "2026-12-15T09:00:00Z", status: "PENDING_REVIEW", maxPoints: 10, percent: null, passed: null,
        classroom_id: "cls", ai_score: 7, ai_feedback: "Presque juste", reviewed_at: null, grade_history: [],
        exercise: { id: "e1", type: "QRO", title: "Capitale ?", parameters: { expectedAnswer: "Yaoundé" } },
        student: { user_id: "u1", firstname: "Esther", lastname: "Demo", email: "e@d.cm" },
    };

    it("valide la proposition de l'IA et retire la copie de la file", async () => {
        mockQueue.mockResolvedValue([copy]);
        mockReview.mockResolvedValue({ revision: false, submission: { ...copy, score: 7, status: "GRADED" } });
        render(<SubmissionReview classId="cls" />);
        expect(await screen.findByText("Proposition de l'IA : 7/10")).toBeInTheDocument();
        fireEvent.click(screen.getByText("Valider la proposition"));
        await waitFor(() => expect(mockReview).toHaveBeenCalledWith({ submission_id: "s1", classroom_id: "cls", accept_ai: true, expected_status: "PENDING_REVIEW", expected_score: null }));
        await waitFor(() => expect(screen.getByText("Aucune copie à corriger.")).toBeInTheDocument());
    });

    it("refuse une note hors barème sans appeler l'API", async () => {
        mockQueue.mockResolvedValue([copy]);
        render(<SubmissionReview classId="cls" />);
        fireEvent.click(await screen.findByText("Mettre une autre note"));
        fireEvent.change(screen.getByLabelText("Note :"), { target: { value: "12" } });
        fireEvent.click(screen.getByText("Enregistrer la note"));
        expect(mockReview).not.toHaveBeenCalled();
    });
});


describe("objectifs dans le sommaire des lecteurs", () => {
    it("affiche le nombre d'objectifs et leurs libellés pour les lecteurs d'écran", () => {
        render(<ObjectivesBadge objectives={[{ id: "o1", label: "Connaître la capitale" }, { id: "o2", label: "Lire une carte" }]} />);
        expect(screen.getByLabelText("2 objectifs : Connaître la capitale ; Lire une carte")).toHaveTextContent("2");
    });

    it("n'affiche rien sans objectif", () => {
        const { container } = render(<ObjectivesBadge objectives={[]} />);
        expect(container).toBeEmptyDOMElement();
    });
});


describe("traductions du parcours (anglais)", () => {
    const FRENCH = /[àâçéèêëîïôûùüÿœ]|\b(objectif|réviser|correction|copies|enseignant|note|seuil|reprenez)\b/i;

    it("encadré du lecteur entièrement en anglais", () => {
        const { container } = render(
            <LearningPathPanel structure={structure} currentNotionId="n1" pendingReviewCount={1} resumedNotionName="Maps"
                onDismissResume={vi.fn()} onRestart={vi.fn()} onGoToNotion={vi.fn()}
                progress={{ exercises: [], exercisesToReview: [], notionsToReview: [{ notion_id: "n2", failedExerciseIds: ["e1"] }] }} />, "en");
        fireEvent.click(screen.getByText(/Objectives for this section \(2\)/));
        expect(screen.getByText(/1 exercise awaiting grading by the teacher/)).toBeInTheDocument();
        expect(screen.getByText("To review")).toBeInTheDocument();
        // seuls les libellés saisis par l'enseignant (ici en français) peuvent rester en français
        const text = (container.textContent ?? "").replace(/Connaître la capitale|Lire une carte|Capitales|Cartes|Les bases|Géographie/g, "");
        expect(text).not.toMatch(FRENCH);
    });

    it("fenêtre des objectifs en anglais", () => {
        render(<ObjectivesDialog isOpen onClose={vi.fn()} projectName="Course" granule={{ type: "chapter", id: "c1", title: "Maps" }} initialObjectives={[]} />, "en");
        expect(screen.getByText("Learning objectives")).toBeInTheDocument();
        expect(screen.getByText("Chapter: Maps")).toBeInTheDocument();
        expect(screen.getByLabelText("New objective")).toBeInTheDocument();
        expect(document.body.textContent).not.toMatch(FRENCH);
    });

    it("écran de correction en anglais", async () => {
        mockQueue.mockResolvedValue([{
            id: "s1", exercise_id: "e1", student_id: "u1", answers: { text: "Yaounde" }, score: null, feedback: null,
            submitted_at: "2026-12-15T09:00:00Z", status: "PENDING_REVIEW", maxPoints: 10, percent: null, passed: null,
            classroom_id: "cls", ai_score: 7, ai_feedback: "Close", reviewed_at: null, grade_history: [],
            exercise: { id: "e1", type: "QRO", title: "Capital?", parameters: { expectedAnswer: "Yaounde" } },
            student: { user_id: "u1", firstname: "Esther", lastname: "Demo", email: "e@d.cm" },
        }]);
        const { container } = render(<SubmissionReview classId="cls" />, "en");
        expect(await screen.findByText("AI proposal: 7/10")).toBeInTheDocument();
        expect(screen.getByText("Grading submissions")).toBeInTheDocument();
        expect(screen.getByRole("tab", { name: "To grade (1)" })).toBeInTheDocument();
        expect(container.textContent).not.toMatch(FRENCH);
    });

    it("repère des objectifs en anglais", () => {
        render(<ObjectivesBadge objectives={[{ id: "o1", label: "Maps" }]} />, "en");
        expect(screen.getByLabelText("1 objective: Maps")).toBeInTheDocument();
    });
});

describe("commentaire de l'IA (correction)", () => {
    const copy = {
        id: "s1", exercise_id: "e1", student_id: "u1", answers: { text: "Yaounde" }, score: null, feedback: null,
        submitted_at: "2026-12-15T09:00:00Z", status: "PENDING_REVIEW", maxPoints: 10, percent: null, passed: null,
        classroom_id: "cls", ai_score: 7, ai_feedback: "Presque juste", reviewed_at: null, grade_history: [],
        exercise: { id: "e1", type: "QRO", title: "Capitale ?", parameters: { expectedAnswer: "Yaoundé" } },
        student: { user_id: "u1", firstname: "Esther", lastname: "Demo", email: "e@d.cm" },
    };

    it("n'est pas pré-rempli : une note saisie sans commentaire n'envoie pas le texte de l'IA", async () => {
        mockQueue.mockResolvedValue([copy]);
        mockReview.mockResolvedValue({ revision: false, submission: { ...copy, score: 5, status: "GRADED" } });
        render(<SubmissionReview classId="cls" />);
        fireEvent.click(await screen.findByText("Mettre une autre note"));
        expect(screen.getByLabelText("Votre commentaire pour l'étudiant (facultatif)")).toHaveValue("");
        fireEvent.change(screen.getByLabelText("Note :"), { target: { value: "5" } });
        fireEvent.click(screen.getByText("Enregistrer la note"));
        await waitFor(() => expect(mockReview).toHaveBeenCalledWith({ submission_id: "s1", classroom_id: "cls", score: 5, expected_status: "PENDING_REVIEW", expected_score: null }));
    });

    it("copie déjà corrigée ailleurs (409) : message et liste rechargée", async () => {
        mockQueue.mockResolvedValue([copy]);
        mockReview.mockRejectedValue(Object.assign(new Error("Conflit"), { status: 409 }));
        render(<SubmissionReview classId="cls" />);
        fireEvent.click(await screen.findByText("Valider la proposition"));
        await waitFor(() => expect(mockQueue).toHaveBeenCalledTimes(2));
    });
});
