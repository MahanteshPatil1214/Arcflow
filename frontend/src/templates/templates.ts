/**
 * Template gallery definitions (Phase 8.1).
 *
 * Each template is a ready-made scene users can start a new project from.
 * Elements use only built-in shape types (rectangle, ellipse, diamond,
 * arrow, line, text) so a template opens without waiting on symbol loads.
 * Scene coordinates are in the canvas's world space.
 */

import type { Scene } from '../engine/types'
import { createDefaultStyle } from '../engine/types'

export interface Template {
  /** Stable id used in URLs and analytics. */
  id: string
  /** Display name shown in the gallery. */
  name: string
  /** Short description of what the template is good for. */
  description: string
  /** Category the template is filed under. */
  category: string
  /** The scene to start the project with. */
  scene: Scene
}

const STYLE = createDefaultStyle()
const FLOW_STYLE = { ...STYLE, fill: '#dbeafe', stroke: '#2563eb' }
const DB_STYLE = { ...STYLE, fill: '#fef3c7', stroke: '#d97706' }
const ACTOR_STYLE = { ...STYLE, fill: '#fce7f3', stroke: '#be185d' }

/** A simple flowchart: start → process → decision → end. */
const flowchart: Template = {
  id: 'flowchart',
  name: 'Flowchart',
  description: 'A basic process flow with decisions and steps.',
  category: 'Process',
  scene: {
    elements: [
      {
        id: 't1',
        type: 'ellipse',
        x: 180,
        y: 60,
        w: 120,
        h: 60,
        rotation: 0,
        text: 'Start',
        style: { ...FLOW_STYLE, fill: '#bfdbfe' },
      },
      {
        id: 'p1',
        type: 'rectangle',
        x: 170,
        y: 160,
        w: 140,
        h: 70,
        rotation: 0,
        text: 'Process order',
        style: FLOW_STYLE,
      },
      {
        id: 'd1',
        type: 'diamond',
        x: 175,
        y: 270,
        w: 130,
        h: 110,
        rotation: 0,
        text: 'Approved?',
        style: DB_STYLE,
      },
      {
        id: 'p2',
        type: 'rectangle',
        x: 60,
        y: 420,
        w: 140,
        h: 70,
        rotation: 0,
        text: 'Request revision',
        style: FLOW_STYLE,
      },
      {
        id: 'p3',
        type: 'rectangle',
        x: 290,
        y: 420,
        w: 140,
        h: 70,
        rotation: 0,
        text: 'Ship order',
        style: FLOW_STYLE,
      },
      {
        id: 't2',
        type: 'ellipse',
        x: 220,
        y: 530,
        w: 120,
        h: 60,
        rotation: 0,
        text: 'End',
        style: { ...FLOW_STYLE, fill: '#fca5a5' },
      },
      {
        id: 'a1',
        type: 'arrow',
        x: 240,
        y: 120,
        w: 0,
        h: 40,
        rotation: 0,
        from: { x: 240, y: 120 },
        to: { x: 240, y: 160 },
        style: STYLE,
      },
      {
        id: 'a2',
        type: 'arrow',
        x: 240,
        y: 230,
        w: 0,
        h: 40,
        rotation: 0,
        from: { x: 240, y: 230 },
        to: { x: 240, y: 270 },
        style: STYLE,
      },
      {
        id: 'a3',
        type: 'arrow',
        x: 210,
        y: 325,
        w: 130,
        h: 0,
        rotation: 0,
        from: { x: 210, y: 325 },
        to: { x: 80, y: 420 },
        style: STYLE,
      },
      {
        id: 'a4',
        type: 'arrow',
        x: 270,
        y: 325,
        w: 130,
        h: 0,
        rotation: 0,
        from: { x: 270, y: 325 },
        to: { x: 360, y: 420 },
        style: STYLE,
      },
      {
        id: 'a5',
        type: 'arrow',
        x: 220,
        y: 490,
        w: 0,
        h: 40,
        rotation: 0,
        from: { x: 220, y: 490 },
        to: { x: 220, y: 530 },
        style: STYLE,
      },
    ],
  },
}

/** A system architecture: client, API, database. */
const architecture: Template = {
  id: 'architecture',
  name: 'System Architecture',
  description: 'Client, API service and database layout.',
  category: 'Architecture',
  scene: {
    elements: [
      {
        id: 'client',
        type: 'rectangle',
        x: 40,
        y: 80,
        w: 150,
        h: 100,
        rotation: 0,
        text: 'Client\nBrowser',
        style: ACTOR_STYLE,
      },
      {
        id: 'api',
        type: 'rectangle',
        x: 260,
        y: 80,
        w: 150,
        h: 100,
        rotation: 0,
        text: 'API Service',
        style: FLOW_STYLE,
      },
      {
        id: 'db',
        type: 'ellipse',
        x: 480,
        y: 90,
        w: 150,
        h: 100,
        rotation: 0,
        text: 'Database',
        style: DB_STYLE,
      },
      {
        id: 'a1',
        type: 'arrow',
        x: 190,
        y: 130,
        w: 70,
        h: 0,
        rotation: 0,
        from: { x: 190, y: 130 },
        to: { x: 260, y: 130 },
        style: STYLE,
      },
      {
        id: 'a2',
        type: 'arrow',
        x: 410,
        y: 130,
        w: 70,
        h: 0,
        rotation: 0,
        from: { x: 410, y: 130 },
        to: { x: 480, y: 130 },
        style: STYLE,
      },
    ],
  },
}

/** A UML-style class diagram with two classes and a relationship. */
const uml: Template = {
  id: 'uml',
  name: 'Class Diagram',
  description: 'Classes, attributes and a generalization relationship.',
  category: 'UML',
  scene: {
    elements: [
      {
        id: 'class-a',
        type: 'rectangle',
        x: 60,
        y: 60,
        w: 170,
        h: 160,
        rotation: 0,
        text: 'Order\n+ id: String\n+ total: Number\n+ place()',
        style: { ...STYLE, stroke: '#1e293b', fill: '#ffffff' },
      },
      {
        id: 'class-b',
        type: 'rectangle',
        x: 340,
        y: 60,
        w: 170,
        h: 160,
        rotation: 0,
        text: 'Payment\n+ id: String\n+ amount: Number\n+ pay()',
        style: { ...STYLE, stroke: '#1e293b', fill: '#ffffff' },
      },
      {
        id: 'rel',
        type: 'arrow',
        x: 230,
        y: 140,
        w: 110,
        h: 0,
        rotation: 0,
        from: { x: 230, y: 140 },
        to: { x: 340, y: 140 },
        style: STYLE,
      },
      {
        id: 'note',
        type: 'text',
        x: 140,
        y: 260,
        w: 190,
        h: 40,
        rotation: 0,
        text: 'Order places Payment',
        style: { ...STYLE, stroke: 'none' },
      },
    ],
  },
}

export const TEMPLATES: Template[] = [flowchart, architecture, uml]

/** The template with the given id, or undefined when it does not exist. */
export function findTemplate(id: string): Template | undefined {
  return TEMPLATES.find((template) => template.id === id)
}

/** Template ids grouped by category, for gallery section headers. */
export function templateCategories(): string[] {
  return [...new Set(TEMPLATES.map((template) => template.category))]
}
