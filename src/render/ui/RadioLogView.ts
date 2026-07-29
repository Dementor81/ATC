import { Container, Text } from "pixi.js";
import { config } from "../../config";
import type { GameEventBus } from "../../domain/events/GameEvents";
import {
  atcLandingClearance,
  pilotLandingReadback,
  pilotUnableToComply,
} from "../../domain/radio/landingPhrases";
import {
  atcTakeoffClearance,
  pilotTakeoffReadback,
} from "../../domain/radio/takeoffPhrases";
import { atcTurnClearance, pilotTurnReadback } from "../../domain/radio/turnPhrases";
import { assignVoice } from "../../speech/assignVoice";
import { detectVoiceList } from "../../speech/detectVoiceList";

const LINE_HEIGHT = 20;
const PADDING_X = 16;
const PADDING_BOTTOM = 16;
const OUTGOING_COLOR = 0x7ec8e3;
const INCOMING_COLOR = 0xc8e37e;

/** Bottom-left radio: current ATC (TX) then delayed pilot readback (RX). */
export class RadioLogView extends Container {
  private readonly outgoing: Text;
  private readonly incoming: Text;
  private readonly voices = detectVoiceList();
  private pending: { text: string; delay: number } | null = null;
  private prevElapsed = 0;

  constructor(bus: GameEventBus) {
    super();

    this.outgoing = this.makeText(OUTGOING_COLOR, 0);
    this.incoming = this.makeText(INCOMING_COLOR, LINE_HEIGHT);
    this.addChild(this.outgoing, this.incoming);

    bus.on("aircraftHeadingChanged", ({ aircraft, heading, direction }) => {
      this.outgoing.text = `TX  ${atcTurnClearance(aircraft.callsign, direction, heading)}`;
      this.incoming.text = "";
      const voice = assignVoice(aircraft.id, this.voices, aircraft.language);
      this.pending = {
        text: `RX  ${pilotTurnReadback(aircraft.callsign, direction, heading)}  [${voice.nameIncludes} ${voice.language}]`,
        delay: config.aircraft.reactionTimeSeconds,
      };
    });

    bus.on("aircraftLandingCleared", ({ aircraft, runwayDesignator, accepted }) => {
      this.outgoing.text = `TX  ${atcLandingClearance(aircraft.callsign, runwayDesignator)}`;
      this.incoming.text = "";
      const voice = assignVoice(aircraft.id, this.voices, aircraft.language);
      const reply = accepted
        ? pilotLandingReadback(aircraft.callsign, runwayDesignator)
        : pilotUnableToComply(aircraft.callsign);
      this.pending = {
        text: `RX  ${reply}  [${voice.nameIncludes} ${voice.language}]`,
        delay: config.aircraft.reactionTimeSeconds,
      };
    });

    bus.on("aircraftTakeoffCleared", ({ aircraft, runwayDesignator }) => {
      this.outgoing.text = `TX  ${atcTakeoffClearance(aircraft.callsign, runwayDesignator)}`;
      this.incoming.text = "";
      const voice = assignVoice(aircraft.id, this.voices, aircraft.language);
      this.pending = {
        text: `RX  ${pilotTakeoffReadback(aircraft.callsign, runwayDesignator)}  [${voice.nameIncludes} ${voice.language}]`,
        delay: config.aircraft.reactionTimeSeconds,
      };
    });
  }

  /** Advance pending readback using simulation elapsed time (respects pause/speed). */
  update(elapsedSeconds: number): void {
    const dt = Math.max(0, elapsedSeconds - this.prevElapsed);
    this.prevElapsed = elapsedSeconds;
    if (dt === 0 || !this.pending) return;

    this.pending.delay -= dt;
    if (this.pending.delay <= 0) {
      this.incoming.text = this.pending.text;
      this.pending = null;
    }
  }

  layout(screenHeight: number): void {
    this.position.set(PADDING_X, screenHeight - PADDING_BOTTOM - LINE_HEIGHT * 2);
  }

  private makeText(fill: number, y: number): Text {
    const text = new Text({
      text: "",
      style: { fill, fontSize: 14, fontFamily: "monospace" },
    });
    text.position.set(0, y);
    return text;
  }
}
