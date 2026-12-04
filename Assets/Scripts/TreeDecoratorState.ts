/**
 * TreeDecoratorState.ts — pure experience state (no scene access, not a component).
 *
 * Owns: phase ('choosing' | 'decorating' | 'finale'), chosen size, ornament config
 *       {color, stampKind, stampValue}, attached decoration records, completed-return count.
 * Expects: nothing. Constructed and mutated only by TreeDecoratorMain.
 * Must not: touch SceneObjects, components, UI, or audio.
 */
import { AttachRecord, ORNAMENT_COLORS, STAMP_KINDS, isValidSize } from "./TreeDecoratorSceneContracts";

export type Phase = "choosing" | "decorating" | "finale";

export class TreeDecoratorState {
    phase: Phase = "choosing";
    size: string | null = null;
    ornamentColor: string = "red";
    stampKind: string = "none";
    stampValue: string = "";
    attached: AttachRecord[] = [];
    returnsCompleted: number = 0;

    reset(): void {
        this.phase = "choosing";
        this.size = null;
        this.ornamentColor = "red";
        this.stampKind = "none";
        this.stampValue = "";
        this.attached = [];
        this.returnsCompleted = 0;
    }

    /** Returns false (and changes nothing) for an unknown size key. */
    chooseSize(size: string): boolean {
        if (!isValidSize(size)) return false;
        this.size = size;
        this.phase = "decorating";
        return true;
    }

    setPhase(p: Phase): void {
        this.phase = p;
    }

    /** Returns false for an unknown color name. */
    setOrnamentColor(color: string): boolean {
        const c = (color || "").toLowerCase();
        if (ORNAMENT_COLORS.indexOf(c) < 0) return false;
        this.ornamentColor = c;
        return true;
    }

    /** kind 'letter' | 'emoji' | 'none'. Letters are upper-cased to one char. */
    setStamp(kind: string, value: string): boolean {
        const k = (kind || "").toLowerCase();
        if (STAMP_KINDS.indexOf(k) < 0) return false;
        this.stampKind = k;
        if (k === "none") this.stampValue = "";
        else if (k === "letter") this.stampValue = (value || "A").substring(0, 1).toUpperCase();
        else this.stampValue = value || "";
        return true;
    }

    addAttached(rec: AttachRecord): void {
        this.attached.push(rec);
    }

    clearAttached(): void {
        this.attached = [];
    }

    noteReturnCompleted(): void {
        this.returnsCompleted++;
    }
}
