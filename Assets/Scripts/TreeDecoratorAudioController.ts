/**
 * TreeDecoratorAudioController
 *
 * CONTRACT
 *   Lives on: authored "TreeDecoratorRoot".
 *   Owns: all audio for the tree decorator experience. No UI, no Text, no
 *         references to other scripts.
 *   onAwake: creates one child SceneObject + AudioComponent per cue under this
 *            SceneObject (own components only). Starts looping music if
 *            playMusicOnStart.
 *   Produces:
 *     playClick(): void
 *     playPickup(): void
 *     playSnap(): void
 *     playReturn(): void
 *     playFinale(): void
 *     startMusic(): void
 *     stopMusic(): void
 *     setMusicVolume(v: number): void
 *     isMusicPlaying(): boolean
 *   Logs "[Audio]" only on music start/stop.
 */
@component
export class TreeDecoratorAudioController extends BaseScriptComponent {
  @input
  @widget(new SliderWidget(0, 1, 0.05))
  musicVolume: number = 0.4;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  sfxVolume: number = 0.9;

  @input
  playMusicOnStart: boolean = true;

  private readonly clickTrack: AudioTrackAsset = requireAsset("../GeneratedSFX/ButtonClick.wav") as AudioTrackAsset;
  private readonly pickupTrack: AudioTrackAsset = requireAsset("../GeneratedSFX/DecorationPickup.wav") as AudioTrackAsset;
  private readonly snapTrack: AudioTrackAsset = requireAsset("../GeneratedSFX/SnapToBranch.wav") as AudioTrackAsset;
  private readonly returnTrack: AudioTrackAsset = requireAsset("../GeneratedSFX/ReturnWhoosh.wav") as AudioTrackAsset;
  private readonly finaleTrack: AudioTrackAsset = requireAsset("../GeneratedSFX/FinaleShimmer.wav") as AudioTrackAsset;
  private readonly musicTrack: AudioTrackAsset = requireAsset("../GeneratedSFX/BackgroundMusic.wav") as AudioTrackAsset;

  private clickAudio: AudioComponent | null = null;
  private pickupAudio: AudioComponent | null = null;
  private snapAudio: AudioComponent | null = null;
  private returnAudio: AudioComponent | null = null;
  private finaleAudio: AudioComponent | null = null;
  private musicAudio: AudioComponent | null = null;

  onAwake(): void {
    this.clickAudio = this.makeSource("SFX_Click", this.clickTrack, false);
    this.pickupAudio = this.makeSource("SFX_Pickup", this.pickupTrack, false);
    this.snapAudio = this.makeSource("SFX_Snap", this.snapTrack, false);
    this.returnAudio = this.makeSource("SFX_Return", this.returnTrack, false);
    this.finaleAudio = this.makeSource("SFX_Finale", this.finaleTrack, false);
    this.musicAudio = this.makeSource("Music", this.musicTrack, true);

    if (this.playMusicOnStart) {
      this.startMusic();
    }
  }

  playClick(): void { this.playSfx(this.clickAudio); }
  playPickup(): void { this.playSfx(this.pickupAudio); }
  playSnap(): void { this.playSfx(this.snapAudio); }
  playReturn(): void { this.playSfx(this.returnAudio); }
  playFinale(): void { this.playSfx(this.finaleAudio); }

  startMusic(): void {
    const a = this.musicAudio;
    if (!a || a.isPlaying()) return;
    a.play(-1);
    print("[Audio] music started");
  }

  stopMusic(): void {
    const a = this.musicAudio;
    if (!a || !a.isPlaying()) return;
    a.stop(false);
    print("[Audio] music stopped");
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicAudio) this.musicAudio.volume = this.musicVolume;
  }

  isMusicPlaying(): boolean {
    return this.musicAudio ? this.musicAudio.isPlaying() : false;
  }

  private playSfx(a: AudioComponent | null): void {
    if (!a) return;
    if (a.isPlaying()) a.stop(false);
    a.play(1);
  }

  private makeSource(name: string, track: AudioTrackAsset, isMusic: boolean): AudioComponent | null {
    if (!track) {
      print("[Audio] missing track for " + name);
      return null;
    }
    const obj = global.scene.createSceneObject(name);
    obj.setParent(this.getSceneObject());
    const audio = obj.createComponent("Component.AudioComponent") as AudioComponent;
    audio.audioTrack = track;
    try {
      audio.playbackMode = isMusic ? Audio.PlaybackMode.LowPower : Audio.PlaybackMode.LowLatency;
    } catch (e) {
      // Preview may not support playbackMode; default mode is fine.
    }
    audio.volume = isMusic ? this.musicVolume : this.sfxVolume;
    return audio;
  }
}
