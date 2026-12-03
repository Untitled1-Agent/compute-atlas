"use strict";

// Interior evidence is attached to a reviewed campus identity, never to a nearby roof.
const ATLAS_INTERIORS = {
  "osm-relation-19988712": {
    id: "prineville-2011",
    name: "Prineville",
    place: "Prineville, Oregon",
    label: "Open Compute design · April 2011",
    source: "https://mvdirona.com/jrh/talksandpapers/Open_Compute_Project_Data_Center_v1.0.pdf#page=10",
    sourceLabel: "Open Compute specification · Figure 2",
    operator: "https://engineering.fb.com/2011/04/07/data-center-engineering/building-efficient-data-centers-with-the-open-compute-project/",
    note: "Interactive reconstruction of the published 2011 airflow section. Geometry, repetitions, and proportions are illustrative.",
    zones: [
      { id: "supply", label: "Supply plenum", color: "#7ce6ff", point: [0, 0, 1.77], text: "Air is filtered and can be cooled by evaporation in the mechanical penthouse. Supply fans push it down through openings above the cold aisles." },
      { id: "racks", label: "Server rows", color: "#eafaff", point: [-.66, .35, .76], text: "Server cabinets face the cold aisles. Air passes through the front of the cabinets and carries heat out through the back." },
      { id: "return", label: "Contained hot aisle", color: "#ffab73", point: [0, -.68, .68], text: "Hot-aisle containment keeps exhaust apart from incoming air. The return plenum sends it back for mixing or lets it exhaust from the building." }
    ]
  },
  "osm-relation-9474864": {
    id: "lenoir-2012",
    name: "Google Lenoir",
    place: "Lenoir, North Carolina",
    label: "Google's public walkthrough · October 2012",
    source: "https://blog.google/innovation-and-ai/infrastructure-and-cloud/global-network/googles-data-centers-inside-look/",
    sourceLabel: "Google’s walkthrough announcement",
    video: "avP5d16wEp0",
    note: "Google filmed a route through its Lenoir facility for the 2012 Street View release. The player loads from YouTube when you choose to play."
  }
};
const atlasInteriorFor = (id = uaState.selected) =>
  Object.hasOwn(ATLAS_INTERIORS, id) ? ATLAS_INTERIORS[id] : null;
const atlasCurrentInterior = () => {
  const opening = atlasInteriorFor();
  return uaState.scale === 5 && uaState.interior === opening?.id ? opening : null;
};

const ATLAS_CUTAWAY_CAMERA = { yaw: -.48, pitch: .65, zoom: 1 };
const ATLAS_CUTAWAY_LIMITS = { yaw: [-Math.PI, Math.PI], pitch: [.25, 1.38], zoom: [.65, 2.6] };

function atlasParseInteriorView(value, interior) {
  if (!interior?.zones || !value || value.length > 180) return null;
  try {
    const { plan, yaw, pitch, zoom, zone } = JSON.parse(value);
    if (typeof plan !== "boolean" || (plan && zone === "supply") ||
        !interior.zones.some(item => item.id === zone) ||
        !Object.entries({ yaw, pitch, zoom }).every(([key, number]) => {
          const [min, max] = ATLAS_CUTAWAY_LIMITS[key];
          return Number.isFinite(number) && number >= min && number <= max;
        })) return null;
    return { plan, yaw, pitch, zoom, zone };
  } catch {
    return null;
  }
}

function atlasInteriorRail(interior) {
  const selected = interior.zones?.find(zone => zone.id === uaState.interiorView?.zone) || interior.zones?.[0];
  return `<section class="flight-interior-rail"><p class="flight-kicker">${esc(interior.label)}</p>
    <h2>${interior.zones ? "Follow the air." : "Walk the server floor."}</h2>
    <p>${esc(interior.note)}</p>
    ${selected ? `<div class="flight-zones" aria-label="Section annotations">${interior.zones.map(zone => `<button data-flight-zone="${zone.id}" aria-pressed="${zone === selected}">
      <i style="--zone-color:${zone.color}"></i><span>${zone.label}</span></button>`).join("")}</div>
      <p class="flight-zone-text" aria-live="polite">${selected.text}</p>` : ""}
    <div class="flight-interior-sources">${catalogLink(interior.source, interior.sourceLabel)}${interior.operator ? catalogLink(interior.operator, "Meta’s original disclosure") : catalogLink("https://www.youtube.com/watch?v=" + interior.video, "Watch on YouTube")}</div></section>`;
}

function atlasInteriorMap(interior) {
  const plan = uaState.interiorView?.plan ?? false;
  return `<section class="ua-map-panel atlas-map-panel flight-interior-panel">
    <div class="ua-map-head"><div><h2>${esc(interior.name)} · Interior</h2><p>${esc(interior.label)}</p></div>
      <div class="ui-map-actions"><button data-flight-exterior>Exterior</button><button data-ua-share>Share</button></div></div>
    <div class="ua-map-stage flight-interior-stage">
      <canvas id="ua-map" ${interior.zones ? 'tabindex="0" aria-label="Prineville airflow section. Drag or use arrow keys to orbit, plus or minus to zoom. Annotations are available beside the section."' : 'aria-hidden="true"'}></canvas>
      ${interior.zones ? `<div class="flight-cutaway-tools" aria-label="Interior camera">
        <button data-flight-section="section" aria-pressed="${!plan}">Section</button><button data-flight-section="plan" aria-pressed="${plan}">Plan</button>
        <button data-ua-map="in" aria-label="Zoom in">+</button><button data-ua-map="out" aria-label="Zoom out">−</button><button data-ua-map="reset" aria-label="Reset section">◎</button>
      </div><span class="flight-section-caption">2011 design section · schematic</span>` : `<div class="flight-video-cover"><span class="flight-kicker">Google Street View archive</span>
      <strong>Inside Lenoir</strong><button class="flight-primary" data-flight-video>Play the walkthrough</button></div>`}
    </div>
    ${atlasFlightControls()}
    <footer class="ua-map-attribution">${catalogLink(interior.source, interior.sourceLabel)}<span>${interior.zones ? "Historical design · schematic" : "Operator footage · 2012"}</span></footer>
  </section>`;
}

class AtlasInteriorScene {
  constructor(canvas, interior, view) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.interior = interior;
    this.plan = view?.plan ?? false;
    this.zone = interior.zones?.find(zone => zone.id === view?.zone) || interior.zones?.[0];
    const { yaw, pitch, zoom } = view || ATLAS_CUTAWAY_CAMERA;
    Object.assign(this, { yaw, pitch, zoom });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    if (!interior.zones) return;
    this.gestures = new AtlasPointerGestures(canvas, {
      start: e => { this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch }; },
      move: e => {
        if (!this.drag || this.plan) return;
        this.yaw = this.drag.yaw + (e.clientX - this.drag.x) * .007;
        this.pitch = this.clampPitch(this.drag.pitch + (e.clientY - this.drag.y) * .005);
        this.viewChanged();
      },
      cancel: () => { this.drag = null; },
      end: (e, cancelled) => {
        const drag = this.drag;
        this.drag = null;
        if (cancelled || !drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) return;
        const rect = canvas.getBoundingClientRect();
        const hit = this.screenZones.find(({ x, y }) => Math.hypot(x - e.clientX + rect.left, y - e.clientY + rect.top) < 23);
        if (hit) this.select(hit.zone.id);
      },
      pinch: factor => this.zoomTo(this.zoom * factor)
    });
    this.wheelHandler = e => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.h : 1);
      this.zoomTo(this.zoom * Math.exp(-Math.max(-200, Math.min(200, delta)) * .0025));
    };
    this.keyHandler = e => {
      const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "Home"];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      if (e.key === "Home") return this.reset();
      if (["+", "=", "-"].includes(e.key)) return this.zoomTo(this.zoom * (e.key === "-" ? 1 / 1.2 : 1.2));
      if (this.plan) return;
      this.yaw += (Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")) * .12;
      this.pitch = this.clampPitch(this.pitch + (Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown")) * .08);
      this.viewChanged();
    };
    canvas.addEventListener("wheel", this.wheelHandler, { passive: false });
    canvas.addEventListener("keydown", this.keyHandler);
  }
  destroy() {
    clearTimeout(this.viewTimer);
    this.resizeObserver.disconnect();
    this.gestures?.destroy();
    this.canvas.removeEventListener("wheel", this.wheelHandler);
    this.canvas.removeEventListener("keydown", this.keyHandler);
  }
  clampPitch(value) {
    const [min, max] = ATLAS_CUTAWAY_LIMITS.pitch;
    return Math.max(min, Math.min(max, value));
  }
  zoomTo(value) {
    const [min, max] = ATLAS_CUTAWAY_LIMITS.zoom;
    this.zoom = Math.max(min, Math.min(max, value));
    this.viewChanged();
  }
  reset() { Object.assign(this, ATLAS_CUTAWAY_CAMERA); this.viewChanged(); }
  viewChanged() {
    this.draw();
    if (!this.zone) return;
    const { plan, yaw, pitch, zoom, zone } = this;
    const sharedYaw = Math.abs(yaw) <= Math.PI ? yaw : Math.atan2(Math.sin(yaw), Math.cos(yaw));
    uaState.interiorView = { plan, yaw: sharedYaw, pitch, zoom, zone: zone.id };
    this.viewRoute = location.hash;
    clearTimeout(this.viewTimer);
    this.viewTimer = setTimeout(() => this.flushView(), 220);
  }
  flushView() {
    if (this.viewTimer == null) return;
    clearTimeout(this.viewTimer);
    this.viewTimer = null;
    if (globe === this && atlasCurrentInterior() === this.interior && state.view === "atlas" &&
        !state.drawer && location.hash === this.viewRoute) {
      history.replaceState(null, "", uaURL());
    }
  }
  resize() {
    this.w = this.canvas.parentElement.clientWidth;
    this.h = this.canvas.parentElement.clientHeight;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.draw();
  }
  select(id) {
    const zone = this.interior.zones.find(item => item.id === id);
    if (!zone) return;
    this.zone = zone;
    if (id === "supply") this.plan = false;
    document.querySelectorAll("[data-flight-section]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.flightSection === "plan") === this.plan)));
    document.querySelectorAll("[data-flight-zone]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.flightZone === id)));
    const description = $(".flight-zone-text");
    if (description.textContent !== zone.text) description.textContent = zone.text;
    this.viewChanged();
  }
  setPlan(plan) {
    this.plan = plan;
    this.select(plan && this.zone.id === "supply" ? "racks" : this.zone.id);
  }
  project([x, y, z]) {
    const yaw = this.plan ? 0 : this.yaw, pitch = this.plan ? Math.PI / 2 : this.pitch;
    const a = x * Math.cos(yaw) - y * Math.sin(yaw), b = x * Math.sin(yaw) + y * Math.cos(yaw);
    const scale = Math.min(this.w / 6.8, this.h / 4.65) * this.zoom;
    return {
      x: this.w * .5 + a * scale,
      y: this.h * (this.plan ? .5 : .6) - (b * Math.sin(pitch) + z * Math.cos(pitch)) * scale,
      depth: b * Math.cos(pitch) - z * Math.sin(pitch)
    };
  }
  poly(points, fill, stroke, close = true) {
    const c = this.ctx;
    c.beginPath();
    points.forEach(({ x, y }, i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    if (close) c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }
  draw() {
    if (!this.w || !this.h) return;
    const c = this.ctx, { w, h } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const wash = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * .66);
    wash.addColorStop(0, "#152939"); wash.addColorStop(1, "#060a14");
    c.fillStyle = wash; c.fillRect(0, 0, w, h);
    const floor = (x, y, z = 0) => this.project([x, y, z]);
    c.lineWidth = .7;
    for (let i = -10; i <= 10; i++) {
      this.poly([floor(i / 2, -4), floor(i / 2, 4)], null, "#81cad120", false);
      this.poly([floor(-5, i / 2), floor(5, i / 2)], null, "#81cad120", false);
    }
    if (!this.interior.zones) return;
    const rect = (x, y, a, b, z = 0) => [[x, y, z], [a, y, z], [a, b, z], [x, b, z]];
    this.poly(rect(-2.8, -1.5, 2.8, 1.5).map(p => this.project(p)), "#101e2fee", "#6bacbb9c");
    for (const [left, right, color] of [[-2.5, -1.61, "#164352"], [-.53, .53, "#523132"], [1.61, 2.5, "#164352"]]) {
      this.poly(rect(left, -1.25, right, 1.25, .02).map(p => this.project(p)), color, null);
    }
    const surfaces = [];
    for (const x of [-1.52, -.95, .63, 1.2]) for (let row = 0; row < 7; row++) {
      const y = -1.16 + row * .34, a = x + .32, b = y + .24, z = .72;
      const bottom = rect(x, y, a, b), top = rect(x, y, a, b, z);
      const add = (points, fill) => {
        const projected = points.map(p => this.project(p));
        surfaces.push({ projected, fill, depth: projected.reduce((sum, p) => sum + p.depth, 0) / projected.length });
      };
      if (!this.plan) for (let i = 0; i < 4; i++) {
        const next = (i + 1) % 4;
        add([bottom[i], bottom[next], top[next], top[i]], i % 2 ? "#253f52" : "#182b3b");
      }
      add(top, this.zone.id === "racks" ? "#84cfdd" : "#498294");
    }
    for (const { projected, fill } of surfaces.sort((a, b) => b.depth - a.depth)) this.poly(projected, fill, "#6aadc0a6");
    if (!this.plan) {
      this.poly(rect(-2.47, -.95, 2.47, .95, 1.66).map(p => this.project(p)), "#58b0d221", "#79d6ef8d");
      c.setLineDash([6, 6]); c.lineWidth = 2;
      for (const x of [-2.04, 2.04]) this.poly([[x, .85, 1.66], [x, .05, 1.66], [x, .05, .24]].map(p => this.project(p)), null, "#79e1fa", false);
      this.poly([[0, -.65, .25], [0, -.65, 1.34], [0, .8, 1.34]].map(p => this.project(p)), null, "#ffab73", false);
      c.setLineDash([]);
    }
    this.screenZones = this.interior.zones.filter(zone => !this.plan || zone.id !== "supply").map(zone => ({ ...this.project(zone.point), zone }));
    for (const { x, y, zone } of this.screenZones) {
      const selected = this.zone === zone;
      c.beginPath(); c.arc(x, y, selected ? 15 : 10, 0, Math.PI * 2);
      c.fillStyle = "#091724"; c.fill(); c.strokeStyle = zone.color; c.lineWidth = selected ? 2 : 1.1; c.stroke();
      c.beginPath(); c.arc(x, y, selected ? 4 : 2.5, 0, Math.PI * 2); c.fillStyle = zone.color; c.fill();
    }
  }
}
