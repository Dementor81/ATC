import { Application, Assets, Container, Graphics, Texture } from "pixi.js";
import aircraftUrl from "../../assets/aircraft.svg";
import type { Aircraft } from "../domain/Aircraft";
import type { Airspace } from "../domain/Airspace";
import { AIRFIELDS } from "../domain/airfields";
import { DESTINATIONS } from "../domain/destinations";
import type { GameEventBus } from "../domain/events/GameEvents";
import type { Simulation } from "../domain/Simulation";
import { AircraftView } from "./AircraftView";
import { AirfieldView } from "./AirfieldView";
import { Camera } from "./Camera";
import { DestinationView } from "./DestinationView";
import { HudView } from "./ui/HudView";
import { MainMenuView } from "./ui/MainMenuView";
import { RadioLogView } from "./ui/RadioLogView";
import { SpeedControls } from "./ui/SpeedControls";

/** Owns the PixiJS application and keeps the scene in sync with the domain. */
export class GameRenderer {
  readonly app = new Application();
  readonly camera = new Camera();

  readonly world = new Container();
  private readonly airfieldLayer = new Container();
  private readonly destinationLayer = new Container();
  private readonly aircraftLayer = new Container();
  private readonly warnings = new Graphics();
  private readonly aircraftViews = new Map<string, AircraftView>();
  private readonly airfieldViews: AirfieldView[] = [];
  private texture!: Texture;
  private hud!: HudView;
  private radio!: RadioLogView;
  private speedControls!: SpeedControls;
  private mainMenu!: MainMenuView;

  constructor(
    private readonly bus: GameEventBus,
    private readonly simulation: Simulation,
    private readonly airspace: Airspace,
  ) {}

  async init(onStart: () => void): Promise<void> {
    await this.app.init({
      resizeTo: window,
      background: "#0a0f14",
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio,
    });
    document.body.appendChild(this.app.canvas);

    this.texture = await Assets.load(aircraftUrl);

    for (const airfield of AIRFIELDS) {
      const runway = airfield.runways[0];
      const landingHeading = runway
        ? runway.takeoffHeading(this.airspace.windFromDeg)
        : 0;
      const view = new AirfieldView(airfield, landingHeading);
      this.airfieldViews.push(view);
      this.airfieldLayer.addChild(view);
    }
    for (const destination of DESTINATIONS) {
      this.destinationLayer.addChild(new DestinationView(destination));
    }

    this.world.addChild(
      this.airfieldLayer,
      this.destinationLayer,
      this.warnings,
      this.aircraftLayer,
    );
    this.app.stage.addChild(this.world);
    this.app.stage.hitArea = this.app.screen;

    this.hud = new HudView(this.bus);
    this.radio = new RadioLogView(this.bus);
    this.speedControls = new SpeedControls(this.simulation, this.bus);
    this.mainMenu = new MainMenuView(onStart);
    this.app.stage.addChild(this.hud, this.radio, this.speedControls, this.mainMenu);
    this.mainMenu.layout(this.app.screen.width, this.app.screen.height);
    this.speedControls.layout(this.app.screen.width);

    this.subscribe();
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  private subscribe(): void {
    this.bus.on("aircraftSpawned", ({ aircraft }) => this.addAircraft(aircraft));
    this.bus.on("aircraftRemoved", ({ aircraft }) => this.removeAircraft(aircraft));
    this.bus.on("aircraftSelected", ({ aircraft }) =>
      this.aircraftViews.get(aircraft.id)?.setSelected(true),
    );
    this.bus.on("aircraftDeselected", ({ aircraft }) =>
      this.aircraftViews.get(aircraft.id)?.setSelected(false),
    );
  }

  private addAircraft(aircraft: Aircraft): void {
    const view = new AircraftView(aircraft, this.texture);
    this.aircraftViews.set(aircraft.id, view);
    this.aircraftLayer.addChild(view);
  }

  private removeAircraft(aircraft: Aircraft): void {
    const view = this.aircraftViews.get(aircraft.id);
    if (!view) return;
    view.destroy({ children: true });
    this.aircraftViews.delete(aircraft.id);
  }

  /** Refresh the scene every frame from current domain state. */
  render(airspace: Airspace): void {
    this.camera.resize(this.app.screen.width, this.app.screen.height);
    this.world.scale.set(this.camera.scale);
    this.world.position.set(this.camera.offsetX, this.camera.offsetY);

    for (const view of this.aircraftViews.values()) view.sync();
    const hover = airspace.clearanceHover;
    for (const view of this.airfieldViews) {
      view.setHover(hover?.airfield === view.airfield ? hover.runway : null);
    }
    this.drawWarnings(airspace);

    this.hud.setElapsed(this.simulation.elapsedSeconds);
    this.radio.update(this.simulation.elapsedSeconds);
    this.radio.layout(this.app.screen.height);
    this.speedControls.layout(this.app.screen.width);
    if (this.mainMenu.visible) {
      this.mainMenu.layout(this.app.screen.width, this.app.screen.height);
    }
  }

  private drawWarnings(airspace: Airspace): void {
    this.warnings.clear();
    for (const [a, b] of airspace.conflicts) {
      this.warnings
        .moveTo(a.position.x, a.position.y)
        .lineTo(b.position.x, b.position.y)
        .stroke({ width: 2, color: 0xff5a5a });
      for (const aircraft of [a, b]) {
        this.warnings
          .circle(aircraft.position.x, aircraft.position.y, 34)
          .stroke({ width: 2, color: 0xff5a5a });
      }
    }
  }
}
