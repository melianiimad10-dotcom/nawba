import { CanvasTexture, LinearMipmapLinearFilter } from 'three';
import { atlasGrid, fitText } from './wall-layout';

const ARABIC = /[\u0600-\u06ff]/;

/**
 * The names of everybody in one shared image. The red channel holds the name
 * and the green one the line below, so that the shader chooses their colours.
 */
export class LabelAtlas {
  readonly texture: CanvasTexture;
  readonly grid: ReturnType<typeof atlasGrid>;
  private readonly context: CanvasRenderingContext2D;
  private readonly drawn: string[] = [];

  constructor(count: number, private readonly font: string) {
    this.grid = atlasGrid(count);
    const canvas = document.createElement('canvas');
    canvas.width = this.grid.columns * this.grid.cellWidth;
    canvas.height = this.grid.rows * this.grid.cellHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw labels.');
    this.context = context;
    this.texture = new CanvasTexture(canvas);
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.anisotropy = 4;
  }

  /** Draw the label of a plate again, only when its text changed. */
  set(index: number, name: string, detail: string): void {
    const text = `${name}\n${detail}`;
    if (this.drawn[index] === text) return;
    this.drawn[index] = text;
    const { cellWidth, cellHeight, columns } = this.grid;
    const x = (index % columns) * cellWidth;
    const y = Math.floor(index / columns) * cellHeight;
    this.context.fillStyle = '#000';
    this.context.fillRect(x, y, cellWidth, cellHeight);
    this.write(name, '#f00', x, y + cellHeight * 0.36, 0.38);
    this.write(detail, '#0f0', x, y + cellHeight * 0.75, 0.25);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }

  private write(text: string, colour: string, x: number, y: number, share: number): void {
    const { context } = this;
    const { cellWidth, cellHeight } = this.grid;
    const setFont = (size: number) => {
      context.font = `600 ${size}px ${this.font}`;
    };
    const largest = Math.round(cellHeight * share);
    const sizes = { largest, smallest: Math.round(largest * 0.6) };
    const fitted = fitText(text, cellWidth * 0.88, sizes, (part, size) => {
      setFont(size);
      return context.measureText(part).width;
    });
    setFont(fitted.size);
    context.direction = ARABIC.test(text) ? 'rtl' : 'ltr';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = colour;
    context.fillText(fitted.text, x + cellWidth / 2, y);
  }
}
