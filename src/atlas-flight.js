"use strict";

const ATLAS_FLIGHTS = [
  { id: "osm-relation-19988712", name: "Prineville", place: "Oregon, United States", evidence: "Explore the data hall and airflow in the 2011 Open Compute design.", continent: [39, -105], local: [.66, .35] },
  { id: "osm-relation-9474864", name: "Google Lenoir", place: "North Carolina, United States", evidence: "Step inside Google’s server floor through its 2012 walkthrough.", continent: [39, -84], local: [.74, .34] },
  { id: "amazon-anthropic-new-carlisle", name: "New Carlisle", place: "Indiana, United States", evidence: "Follow dated aerial imagery down to a reviewed roof outline.", continent: [41, -92], local: [.82, .35], scene: "new-carlisle-sr2-2025" }
];
const ATLAS_FLIGHT_SCALES = ["Orbit", ...UA_SCALES, "Interior"];
const atlasReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let atlasFlight = null;
let atlasPlayerTimer = 0;
let atlasCameraFinish = null;

function atlasFlightControls(record = uaRecord(uaState.selected)) {
  const opening = atlasInteriorFor(record?.id);
  const step = atlasCurrentInterior() ? 7 : uaState.orbit ? 0 : uaState.scale + 1;
  const route = atlasFlight?.route;
  return `<div class="flight-dock">
    <div class="flight-dock-head"><div class="flight-dock-title"><span class="flight-signal" aria-hidden="true"></span><span>${route ? esc(route.name) : "Camera path"}</span></div>
      <div class="flight-dock-actions">${route ? `<button data-flight-play>${atlasFlight.playing ? "Pause" : "Play"}</button>${step < (atlasInteriorFor(route.id) ? 7 : 6) ? '<button data-flight-next>Next stop</button>' : ""}` : ""}<button data-flight-routes aria-haspopup="dialog">Flight routes</button></div></div>
    <nav class="flight-depth" aria-label="Flight scales">${ATLAS_FLIGHT_SCALES.slice(0, opening || route && atlasInteriorFor(route.id) ? 8 : 7).map((label, index) =>
      `<button data-flight-step="${index}" ${index > 0 && index < 7 ? `data-ua-scale="${index - 1}" aria-pressed="${index === step}"` : ""} ${index === step ? 'aria-current="step"' : ""} ${!route && index >= 4 && index < 7 && !record ? "disabled" : ""}><i aria-hidden="true"></i><span>${label}</span></button>`).join("")}</nav>
  </div>`;
}

function atlasOpenFlights() {
  atlasPauseFlight();
  openDrawer("atlas-flights");
  $("#drawer-type").textContent = "COMPUTE ATLAS";
  $("#drawer-content").innerHTML = `<div class="flight-picker"><h1>Choose a flight.</h1>
    <p>Start in orbit and descend through the map. Pause at any scale to explore.</p>
    ${ATLAS_FLIGHTS.map(route => `<button data-flight-launch="${route.id}"><span>${esc(route.place)}</span>
      <strong>${esc(route.name)}</strong><small>${esc(route.evidence)}</small></button>`).join("")}</div>`;
  $("#drawer-content [data-flight-launch]")?.focus({ preventScroll: true });
}

function atlasOrbitCamera(lat = 38, lon = -45, zoom = .72) {
  return { flat: false, lat: Math.max(-85, Math.min(85, lat)), lon: AtlasSpatialMath.longitudeNear(lon, 0), zoom, bounds: [-180, -80, 180, 80] };
}
function atlasLocalCamera(record, lonRadius, latRadius) {
  const lat = Math.max(-82, Math.min(82, record.lat)), lon = AtlasSpatialMath.longitudeNear(record.lon, 0);
  return { flat: true, lat, lon, zoom: 1, bounds: [lon - lonRadius, Math.max(-82, lat - latRadius), lon + lonRadius, Math.min(82, lat + latRadius)] };
}

function atlasFlightJump(index, focus = false) {
  const route = atlasFlight?.route;
  if (!route) return;
  const record = uaRecord(route.id), opening = atlasInteriorFor(route.id);
  if (!record?.mapped) return;
  const last = opening ? 7 : 6;
  if (index < 0 || index > last) return;
  if (index === last) atlasPauseFlight(false);
  atlasFlight.step = index;
  const patch = {
    orbit: index === 0, interior: index === 7 ? opening.id : null,
    scale: Math.max(0, Math.min(5, index - 1)), selected: index >= 3 ? record.id : null,
    region: index === 2 ? record.region : "All",
    country: index >= 3 ? record.country : "All", scope: index >= 3 && index <= 4 ? "viewport" : "geography",
    q: "", operator: "", coverage: "all", collection: "all", page: 0, members: [], topic: "overview",
    feature: null, phase: null, scene: index >= 5 ? route.scene || null : null, sceneCamera: null, camera: null,
    mode: index >= 5 ? "3d" : "plan"
  };
  if (index <= 2) {
    const [lat, lon] = route.continent;
    patch.camera = index === 0 ? atlasOrbitCamera() : atlasOrbitCamera(index === 1 ? 34 : lat, index === 1 ? -66 : lon, index === 1 ? 1.05 : 1.78);
  }
  if (index === 3) patch.camera = atlasLocalCamera(record, 9.5, 5.2);
  if (index === 4) patch.camera = atlasLocalCamera(record, ...route.local);
  if (index >= 6) {
    const scene = CAMPUS_SCENES.scenes.find(item => item.id === route.scene);
    patch.feature = scene?.features[0]?.id || (record.geometry ? record.id : null);
  }
  const crossesInterior = index === 7 || (index === 6 && atlasCurrentInterior());
  if (crossesInterior && uaState.scale === 5 && uaState.selected === record.id && uaState.scene === patch.scene) {
    delete patch.sceneCamera;
  }
  uaGo(patch);
  if (focus) $("[data-flight-step][aria-current]")?.focus({ preventScroll: true });
  atlasScheduleFlight();
}

function atlasScheduleFlight() {
  clearTimeout(atlasPlayerTimer);
  if (!atlasFlight?.playing) return;
  const run = atlasFlight;
  atlasPlayerTimer = setTimeout(() => {
    if (atlasFlight !== run || state.view !== "atlas" || state.drawer || !$("#search-modal").hidden || document.hidden) {
      atlasPauseFlight();
      return;
    }
    atlasFlightJump(run.step + 1);
  }, run.step === 0 ? 2300 : 2700);
}

function atlasPauseFlight(update = true) {
  clearTimeout(atlasPlayerTimer);
  if (!atlasFlight) return;
  atlasFlight.playing = false;
  const play = $("[data-flight-play]");
  if (update && play) play.textContent = "Play";
}

function atlasFlyToScale(index) {
  if (index === 0) {
    const camera = globe instanceof ResearchMap && !globe.flat ? atlasOrbitCamera(globe.lat, globe.lon) : atlasOrbitCamera();
    uaGo({ orbit: true, interior: null, scale: 0, region: "All", country: "All", selected: null, feature: null, scene: null, sceneCamera: null, camera, scope: "geography" });
  } else if (index === 1) {
    const record = uaRecord(uaState.selected);
    const camera = globe instanceof ResearchMap && !globe.flat ? atlasOrbitCamera(globe.lat, globe.lon, 1.05) :
      record?.mapped ? atlasOrbitCamera(record.lat, record.lon, 1.05) : atlasOrbitCamera(24, 20, 1.05);
    uaGo({ orbit: false, scale: 0, camera, selected: null, region: "All", country: "All", scope: "geography" });
  } else if (index === 7) {
    const opening = atlasInteriorFor();
    if (opening) uaGo({ scale: 5, interior: opening.id });
  } else if (index === 6 && atlasCurrentInterior()) {
    uaGo({ scale: 5, interior: null });
  } else {
    const level = index - 1, record = uaRecord(uaState.selected);
    if (level === 1 && record?.mapped) {
      uaGo({ scale: 1, region: record.region, country: "All", camera: atlasOrbitCamera(record.lat, record.lon, 1.64), scope: "geography" });
    } else if (!record && ((level === 1 && uaState.region === "All") || (level === 2 && uaState.country === "All"))) {
      uiPreset(level === 1 ? "atlantic" : "region");
    } else uaScale(level);
  }
  $("[data-flight-step][aria-current]")?.focus({ preventScroll: true });
}

// A transition keeps the selected place as its visual anchor. The source and
// destination projections are drawn by the Atlas renderers themselves.
function atlasFlightPoint(scene, record) {
  if (record?.mapped && scene instanceof ResearchMap) {
    scene.prepare();
    const p = scene.project(record.lon, record.lat);
    if (p.z > 0) return [Math.max(.12, Math.min(.88, p.x / scene.w)), Math.max(.15, Math.min(.85, p.y / scene.h))];
  } else if (record?.mapped && scene instanceof FacilityScene) {
    const p = scene.project3(...scene.local(record.lon, record.lat));
    return [Math.max(.12, Math.min(.88, p.x / scene.w)), Math.max(.15, Math.min(.85, p.y / scene.h))];
  }
  return [.5, .5];
}

function atlasFlyCamera(before, next, record) {
  const stage = next.canvas.parentElement;
  const from = before.camera, to = next.snapshot?.();
  const sameProjection = before.map && next instanceof ResearchMap && from.flat === to.flat;
  const direction = Math.sign(Number(stage.dataset.flightDepth) - before.depth) || 1;
  const duration = sameProjection ? 980 : 1160;
  let frame = 0, outgoing, fade, enter, firstTime;
  const mix = (a, b, t) => a + (b - a) * t;
  const exponential = (a, b, t) => Math.exp(mix(Math.log(a), Math.log(b), t));

  function finish() {
    cancelAnimationFrame(frame);
    fade?.cancel();
    enter?.cancel();
    outgoing?.remove();
    stage.classList.remove("flight-moving");
    if (sameProjection && !next.destroyed) {
      next.cameraFlight = false;
      delete next.flightOrbit;
      Object.assign(next, to);
      next.dirty = true;
    }
    if (atlasCameraFinish === finish) atlasCameraFinish = null;
  }

  atlasCameraFinish = finish;
  stage.classList.add("flight-moving");
  if (sameProjection) {
    const lon = AtlasSpatialMath.longitudeNear(to.lon, from.lon);
    const startLon = (from.bounds[0] + from.bounds[2]) / 2;
    const endLon = AtlasSpatialMath.longitudeNear((to.bounds[0] + to.bounds[2]) / 2, startLon);
    const startY = (mercatorY(from.bounds[1]) + mercatorY(from.bounds[3])) / 2;
    const endY = (mercatorY(to.bounds[1]) + mercatorY(to.bounds[3])) / 2;
    const inv = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / geographicRadians;
    next.cameraFlight = true;
    uaState.camera = to;
    const draw = now => {
      if (next.destroyed) return finish();
      firstTime ??= now;
      const progress = (now - firstTime) / duration;
      if (progress >= 1) return finish();
      const t = progress * progress * (3 - 2 * progress);
      next.flightOrbit = mix(Number(before.depth === 0), Number(next.orbit), t);
      next.lat = mix(from.lat, to.lat, t);
      next.lon = mix(from.lon, lon, t);
      next.zoom = exponential(from.zoom, to.zoom, t);
      if (to.flat) {
        const x = mix(startLon, endLon, t), y = mix(startY, endY, t);
        const dx = exponential(from.bounds[2] - from.bounds[0], to.bounds[2] - to.bounds[0], t) / 2;
        const dy = exponential(mercatorY(from.bounds[3]) - mercatorY(from.bounds[1]), mercatorY(to.bounds[3]) - mercatorY(to.bounds[1]), t) / 2;
        next.bounds = [x - dx, inv(y - dy), x + dx, inv(y + dy)];
      }
      next.draw();
      frame = requestAnimationFrame(draw);
    };
    next.dirty = true;
    draw(performance.now());
    return;
  }

  const [x0, y0] = before.point;
  const [x1, y1] = atlasFlightPoint(next, record);
  const transform = `translate(${(x1-x0)*100}%,${(y1-y0)*100}%) scale(${direction > 0 ? 2.45 : .54})`;
  outgoing = before.image;
  outgoing.className = "flight-frame";
  outgoing.setAttribute("aria-hidden", "true");
  outgoing.style.transformOrigin = `${x0 * 100}% ${y0 * 100}%`;
  stage.append(outgoing);
  fade = outgoing.animate([
    { transform: "none", opacity: 1 },
    { offset: .36, opacity: .94 },
    { transform, opacity: 0 }
  ], { duration, easing: "cubic-bezier(.36,.03,.2,1)", fill: "both" });
  enter = next.canvas.animate([
    { clipPath: `circle(8% at ${x1 * 100}% ${y1 * 100}%)`, opacity: 0 },
    { offset: .24, opacity: .14 },
    { clipPath: `circle(140% at ${x1 * 100}% ${y1 * 100}%)`, opacity: 1 }
  ], { duration, easing: "cubic-bezier(.36,.03,.2,1)", fill: "both" });
  fade.addEventListener("finish", finish, { once: true });
}

const atlasBeforeFlightRender = render;
render = function () {
  atlasCameraFinish?.();
  const previous = globe, previousStage = previous?.canvas?.parentElement;
  const previousDepth = Number(previousStage?.dataset.flightDepth);
  const depth = atlasCurrentInterior() ? 7 : uaState.orbit ? 0 : uaState.scale + 1;
  const record = uaRecord(atlasFlight?.route.id || uaState.selected || previousStage?.dataset.flightRecord);
  const oldCamera = previous?.snapshot?.();
  const changedScale = previousDepth !== depth;
  const changedCamera = uaState.camera && previous instanceof ResearchMap &&
    catalogCameraToken(uaState.camera) !== catalogCameraToken(oldCamera);
  const animate = state.view === "atlas" && previous?.canvas?.width && Number.isFinite(previousDepth) &&
    (changedScale || changedCamera) && !atlasReducedMotion.matches;
  let before;
  if (animate) {
    const needsImage = !(previous instanceof ResearchMap) || depth >= 5 ||
      previous.flat !== (uaState.camera?.flat ?? uaState.scale >= 2);
    const image = needsImage ? document.createElement("canvas") : null;
    if (image) {
      image.width = previous.canvas.width;
      image.height = previous.canvas.height;
      image.getContext("2d").drawImage(previous.canvas, 0, 0);
    }
    before = { image, camera: oldCamera, map: previous instanceof ResearchMap, depth: previousDepth, point: atlasFlightPoint(previous, record) };
  }
  atlasBeforeFlightRender();
  const stage = globe?.canvas?.parentElement;
  if (state.view !== "atlas" || !stage) {
    atlasPauseFlight(false);
    atlasFlight = null;
    return;
  }
  stage.dataset.flightDepth = depth;
  stage.dataset.flightRecord = uaState.selected || "";
  if (before && (before.image || before.map && globe instanceof ResearchMap && before.camera.flat === globe.flat)) {
    atlasFlyCamera(before, globe, record);
  }
};

const atlasBeforeFlightGuide = uaStartGuide;
uaStartGuide = function () {
  atlasPauseFlight(false);
  atlasFlight = null;
  atlasBeforeFlightGuide();
};

const atlasBeforeFlightGo = uaGo;
uaGo = function (patch = {}, replace = false) {
  atlasCameraFinish?.();
  if (!("orbit" in patch) && ("scale" in patch || patch.selected)) patch = { ...patch, orbit: false };
  if (!("interior" in patch) && ("scale" in patch || "selected" in patch || "mode" in patch)) patch = { ...patch, interior: null };
  if (["interior", "selected", "scale"].some(key => key in patch && patch[key] !== uaState[key])) {
    if (globe instanceof AtlasInteriorScene) globe.flushView();
    patch = { ...patch, interiorView: null };
  }
  if (atlasFlight && !("orbit" in patch && "interior" in patch) &&
      ["selected", "scale", "region", "country", "q", "collection", "scope"].some(key => key in patch && patch[key] !== uaState[key])) {
    atlasPauseFlight(false);
    atlasFlight = null;
  }
  atlasBeforeFlightGo(patch, replace);
};
const atlasBeforeFlightURL = uaURL;
uaURL = function () {
  const href = atlasBeforeFlightURL() + (uaState.orbit ? "&orbit=1" : "");
  const interior = atlasCurrentInterior();
  if (!interior) return href;
  const view = interior.zones && uaState.interiorView;
  return href + "&interior=" + interior.id + (view ? "&interiorView=" + encodeURIComponent(JSON.stringify(view)) : "");
};
const atlasBeforeFlightParse = uaParse;
uaParse = function (query) {
  atlasPauseFlight(false);
  atlasFlight = null;
  const params = new URLSearchParams(query);
  uaState.orbit = !query || (params.get("orbit") === "1" && params.get("scale") === "world" && !params.get("selected"));
  uaState.interior = params.get("interior");
  const interior = atlasInteriorFor(params.get("selected"));
  uaState.interiorView = params.get("scale") === "facility" && interior?.id === uaState.interior
    ? atlasParseInteriorView(params.get("interiorView"), interior) : null;
  atlasBeforeFlightParse(query);
};
const atlasBeforeInteriorRail = uaSelectedRail;
uaSelectedRail = function (record, rows) {
  const interior = atlasCurrentInterior();
  if (interior) return atlasInteriorRail(interior);
  return atlasBeforeInteriorRail(record, rows);
};
const atlasBeforeInteriorMount = uaMount;
uaMount = function () {
  const interior = atlasCurrentInterior();
  if (interior) globe = new AtlasInteriorScene($("#ua-map"), interior, uaState.interiorView);
  else atlasBeforeInteriorMount();
};
const atlasBeforeInteriorMapAction = uaMapAction;
uaMapAction = function (action) {
  if (!(globe instanceof AtlasInteriorScene)) return atlasBeforeInteriorMapAction(action);
  if (action === "reset") globe.reset();
  else if (action === "in" || action === "out") globe.zoomTo(globe.zoom * (action === "in" ? 1.3 : 1 / 1.3));
};
const atlasBeforeFlightRefresh = uaRefreshData;
uaRefreshData = function () {
  if (atlasCurrentInterior()) {
    $("#ua-directory").innerHTML = uaRecordTable(uaRows());
    return;
  }
  atlasBeforeFlightRefresh();
  atlasSyncFlightScale();
};

function atlasSyncFlightScale() {
  const stage = globe?.canvas?.parentElement;
  if (!stage || state.view !== "atlas") return;
  const depth = uaState.orbit ? 0 : uaState.scale + 1;
  stage.dataset.flightDepth = depth;
  document.querySelectorAll(".flight-dock [data-flight-step]").forEach(b => {
    if (Number(b.dataset.flightStep) === depth) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
}
document.addEventListener("ua-feature-select", atlasSyncFlightScale);

function atlasOrbitIntro() {
  return `<header class="ua-intro flight-intro"><div class="flight-kicker"><span class="flight-signal" aria-hidden="true"></span> Compute Atlas</div>
    <h1>From orbit<br><em>to the rack.</em></h1>
    <p>Explore the physical world behind compute, from global clusters to the inside of a data hall.</p>
    <div class="flight-entry"><button class="flight-primary" data-flight-step="1">Descend to Earth</button>
    <button class="flight-link" data-flight-routes>Choose a flight</button></div></header>`;
}

window.addEventListener("click", event => {
  const button = event.target.closest("[data-flight-step]");
  if (!button || state.view !== "atlas") return;
  event.stopImmediatePropagation();
  const step = Number(button.dataset.flightStep);
  if (atlasFlight) {
    atlasPauseFlight();
    atlasFlightJump(step, true);
  } else atlasFlyToScale(step);
}, true);

document.addEventListener("click", event => {
  if (state.view !== "atlas") return;
  const data = event.target.closest("button")?.dataset;
  if (!data) return;
  if ("flightRoutes" in data) return atlasOpenFlights();
  if (data.flightLaunch) {
    const route = ATLAS_FLIGHTS.find(candidate => candidate.id === data.flightLaunch);
    if (!route) return;
    $("#tour").hidden = true;
    atlasFlight = { route, step: 0, playing: !atlasReducedMotion.matches };
    atlasFlightJump(0, true);
    if (window.scrollY > 60) $(".ua-map-panel")?.scrollIntoView({ block: "start" });
    return;
  }
  if ("flightPlay" in data && atlasFlight) {
    if (atlasFlight.playing) return atlasPauseFlight();
    atlasFlight.playing = true;
    event.target.closest("button").textContent = "Pause";
    atlasFlightJump(atlasFlight.step >= (atlasInteriorFor(atlasFlight.route.id) ? 7 : 6) ? 0 : atlasFlight.step + 1, true);
    return;
  }
  if ("flightNext" in data && atlasFlight) {
    atlasPauseFlight();
    atlasFlightJump(atlasFlight.step + 1, true);
    return;
  }
  if ("flightEnter" in data) {
    atlasPauseFlight(false);
    atlasFlyToScale(7);
    return;
  }
  if ("flightExterior" in data) {
    atlasPauseFlight(false);
    if (atlasFlight) atlasFlight.step = 6;
    uaGo({ interior: null, scale: 5 });
    $("[data-flight-enter]")?.focus({ preventScroll: true });
    return;
  }
  if (globe instanceof AtlasInteriorScene) {
    if (data.flightZone) globe.select(data.flightZone);
    if (data.flightSection) globe.setPlan(data.flightSection === "plan");
    if ("flightVideo" in data && globe.interior.video) {
      const player = document.createElement("iframe");
      player.className = "flight-video";
      player.title = "Google Lenoir data center walkthrough";
      player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      player.allowFullscreen = true;
      player.referrerPolicy = "strict-origin-when-cross-origin";
      player.src = "https://www.youtube-nocookie.com/embed/" + globe.interior.video + "?autoplay=1";
      $(".flight-video-cover").replaceWith(player);
      player.focus();
    }
  }
});

for (const event of ["pointerdown", "wheel", "keydown"]) {
  document.addEventListener(event, e => {
    if (e.target.id !== "ua-map") return;
    atlasPauseFlight();
    atlasCameraFinish?.();
  }, { capture: true, passive: true });
}
document.addEventListener("visibilitychange", () => { if (document.hidden) atlasPauseFlight(); });
