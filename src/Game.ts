import { Airspace } from "./domain/Airspace";
import { EventBus } from "./domain/events/EventBus";
import type { GameEvents } from "./domain/events/GameEvents";
import { Simulation } from "./domain/Simulation";
import { InputController } from "./input/InputController";
import { GameRenderer } from "./render/GameRenderer";
import { RadioSpeech } from "./speech/RadioSpeech";

/** Composition root. Wires the domain, rendering and input, and drives the loop. */
export class Game {
  private readonly bus = new EventBus<GameEvents>();
  private readonly airspace = new Airspace(this.bus);
  private readonly simulation = new Simulation(this.airspace, this.bus);
  private readonly renderer = new GameRenderer(this.bus, this.simulation, this.airspace);

  async start(): Promise<void> {
    this.simulation.setSpeed(0);

    await this.renderer.init(() => {
      this.airspace.seedInitial();
      this.simulation.setSpeed(1);
    });

    const input = new InputController(
      this.renderer.app.stage,
      this.renderer.world,
      this.renderer.camera,
      this.airspace,
    );
    const radioSpeech = new RadioSpeech(this.bus);

    this.renderer.app.ticker.add((ticker) => {
      this.simulation.advance(ticker.deltaMS / 1000);
      input.update();
      radioSpeech.update(this.simulation.elapsedSeconds);
      this.renderer.render(this.airspace);
    });
  }
}
