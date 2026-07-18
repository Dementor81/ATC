import { config } from "../config";
import { Vector2 } from "../domain/math/Vector2";

/**
 * Maps the fixed-size world onto the resizable screen using a centered
 * "contain" fit (uniform scale with letterboxing).
 */
export class Camera {
  private _scale = 1;
  private _offsetX = 0;
  private _offsetY = 0;

  get scale(): number {
    return this._scale;
  }

  get offsetX(): number {
    return this._offsetX;
  }

  get offsetY(): number {
    return this._offsetY;
  }

  resize(screenWidth: number, screenHeight: number): void {
    const { width, height } = config.world;
    this._scale = Math.min(screenWidth / width, screenHeight / height);
    this._offsetX = (screenWidth - width * this._scale) / 2;
    this._offsetY = (screenHeight - height * this._scale) / 2;
  }

  screenToWorld(screenX: number, screenY: number): Vector2 {
    return new Vector2(
      (screenX - this._offsetX) / this._scale,
      (screenY - this._offsetY) / this._scale,
    );
  }
}
