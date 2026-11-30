import React from 'react';
import {Img, staticFile} from 'remotion';

const WIDTH = 1920;
const HEIGHT = 1080;
const MAP_WIDTH = 1370;
const FPS = 30;
const SERIF = '"Noto Serif SC", "STZhongsong", SimSun, serif';
const SANS = '"Noto Sans SC", "Microsoft YaHei", sans-serif';
const WHITE = '#f2fffa';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const unit = (value) => clamp(value, 0, 1);
const phase = (t, start, end) => unit((t - start) / (end - start));
const ease = (p) => p * p * (3 - 2 * p);
const easeBetween = (t, from, to) => ease(phase(t, from, to));
const lerp = (a, b, p) => a + (b - a) * p;

function project([lng, lat], view) {
  const x = (lng + 180) / 360;
  const y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
  return [(x - view.x) / view.span * MAP_WIDTH, (y - view.y) / view.span * MAP_WIDTH];
}

function line(points) {
  const distance = [0];
  for (let i = 1; i < points.length; i++) {
    distance.push(distance[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return {points, distance, total: distance.at(-1), d: `M ${points.map(p => p.map(v => v.toFixed(2)).join(' ')).join(' L ')}`};
}

function atDistance(route, distance) {
  const target = clamp(distance, 0, route.total);
  let low = 0;
  let high = route.points.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((high + low) / 2);
    if (route.distance[middle] < target) low = middle;
    else high = middle;
  }
  const gap = route.distance[high] - route.distance[low];
  const p = gap === 0 ? 0 : (target - route.distance[low]) / gap;
  return route.points[low].map((v, i) => lerp(v, route.points[high][i], p));
}

function driveProgress(t, {from, to}) {
  const duration = to - from;
  const elapsed = clamp(t - from, 0, duration);
  const launch = Math.min(.27, duration * .19);
  const brake = Math.min(.58, duration * .23);
  const total = duration - (launch + brake) / 2;
  if (elapsed < launch) return elapsed ** 2 / (2 * launch * total);
  if (elapsed > duration - brake) return 1 - (duration - elapsed) ** 2 / (2 * brake * total);
  return (elapsed - launch / 2) / total;
}

const drawMap = (map) => ({
  routes: map.routes.map(r => line(r.map(p => project(p, map.view)))),
  stops: map.stops.map(p => project(p, map.view)),
  waters: map.waters.map(r => line(r.map(p => project(p, map.view))).d),
  context: map.context.map(({name, point}) => ({name, xy: project(point, map.view)})),
  terrain: map.terrain,
});

const blendPose = (a, b, p) => a.map((value, i) => lerp(value, b[i], p));

function travellingPose(t, route, leg, origin, destination) {
  const previous = atDistance(route, route.total * driveProgress(t - .15, leg));
  const current = atDistance(route, route.total * driveProgress(t, leg));
  const ahead = atDistance(route, route.total * driveProgress(t + .35, leg));
  const center = current.map((value, axis) => (previous[axis] + 2 * value + 2 * ahead[axis]) / 5);
  const follow = [center[0], center[1], leg.zoom, leg.roll];
  const duration = leg.to - leg.from;
  const start = easeBetween(t, leg.from, leg.from + Math.min(.76, duration * .43));
  const finish = easeBetween(t, leg.to - Math.min(.95, duration * .43), leg.to);
  return blendPose(blendPose(origin, follow, start), destination, finish);
}

function camera([x, y, zoom, roll]) {
  const angle = roll * Math.PI / 180;
  const squash = lerp(1, .91, unit((zoom - 1.35) / 1.7));
  const a = zoom * Math.cos(angle);
  const b = zoom * Math.sin(angle);
  const c = -zoom * Math.sin(angle) * squash;
  const d = zoom * Math.cos(angle) * squash;
  const e = WIDTH * .51 - a * x - c * y;
  const f = HEIGHT * .51 - b * x - d * y;
  return {
    matrix: `matrix(${a},${b},${c},${d},${e},${f})`,
    screen: ([u, v]) => [a * u + c * v + e, b * u + d * v + f],
    zoom, roll,
  };
}

function MapLayer({id, scene, drawing, view, progress, light}) {
  const {x, y, width, height} = drawing.terrain;
  const px = 1 / view.zoom;
  const grade = light ? `brightness(${light.brightness}) saturate(${light.saturation})` : undefined;
  return <div style={{position: 'absolute', transformOrigin: '0 0', transform: view.matrix}}>
    <Img src={staticFile(drawing.terrain.file ?? `maps/${id}-follow.jpg`)} style={{position: 'absolute', left: x, top: y, width, height, filter: grade}} />
    <svg width={MAP_WIDTH} height={970} style={{overflow: 'visible', position: 'absolute'}}>
      <defs>
        <linearGradient id="water" x1="7%" y1="0%" x2="96%" y2="96%">
          <stop offset="0%" stopColor="#1a5479"/>
          <stop offset="50%" stopColor="#266b99"/>
          <stop offset="100%" stopColor="#4aa8b2"/>
        </linearGradient>
        <clipPath id="shoreline">
          {drawing.waters.map((d, i) => <path key={i} d={`${d} Z`}/>)}
        </clipPath>
      </defs>
      <g style={{filter: grade}}>{drawing.waters.map((d, i) => <g key={i}>
        <path d={`${d} Z`} fill="url(#water)" stroke="#133f4c" strokeWidth={Math.max(1.1, 2.8 * px)}/>
        <path d={`${d} Z`} fill="none" stroke="#82d9cd" strokeWidth="10" opacity=".16" clipPath="url(#shoreline)"/>
        <path d={`${d} Z`} fill="none" stroke="#a5e5ce" strokeWidth="3.3" opacity=".19" clipPath="url(#shoreline)"/>
        <path d={`${d} Z`} fill="none" stroke="#81dec3" strokeWidth={.9 * px} opacity=".62"/>
      </g>)}</g>
      {drawing.routes.map((route, i) => <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={route.d} stroke="#e1eece" strokeWidth={3.7 * px} strokeDasharray={`${5 * px} ${9 * px}`} opacity=".51"/>
        {progress[i] > 0 && <>
          <path d={route.d} pathLength="1" stroke="#082e2d" opacity=".7" strokeWidth={10 * px} strokeDasharray={`${progress[i]} 2`}/>
          <path d={route.d} pathLength="1" stroke={scene.legs[i].tint} strokeWidth={5.4 * px} strokeDasharray={`${progress[i]} 2`}/>
        </>}
      </g>)}
    </svg>
  </div>;
}

function Vehicle({route, leg, progress, view, opacity}) {
  const distance = progress * route.total;
  const p = view.screen(atDistance(route, distance));
  const before = view.screen(atDistance(route, distance - 3.5));
  const after = view.screen(atDistance(route, distance + 4.5));
  const angle = Math.atan2(after[1] - before[1], after[0] - before[0]) * 180 / Math.PI;
  const length = leg.shuttle ? 51 : 43;
  return <g opacity={opacity} transform={`translate(${p[0]} ${p[1]}) rotate(${angle})`}>
    <ellipse cy="4" rx="28" ry="17" fill="#092a2b" opacity=".44"/>
    {[[-12, -11], [-12, 9], [11, -11], [11, 9]].map(([x, y]) =>
      <rect key={`${x}/${y}`} x={x} y={y} width="8" height="4" rx="1.3" fill="#142a2c"/>)}
    <rect x={-length / 2} y="-10" width={length} height="20" rx={leg.shuttle ? 4 : 7}
      fill="#edf6eb" stroke="#264a43" strokeWidth="1.6"/>
    <path d="M 8 -7 H 13 Q 16 -7 17 -4 V 4 Q 16 7 13 7 H 8 Z" fill="#294e58"/>
    <rect x="-13" y="-6" width="8" height="12" rx="2" fill="#577a77"/>
    <path d={`M ${-length / 2 + 2} -5 V 5`} stroke={leg.tint} strokeWidth="2"/>
    <path d="M 18 -6 H 20 M 18 6 H 20" stroke="white" strokeWidth="2.1" strokeLinecap="round"/>
  </g>;
}

function screenEdge([x, y]) {
  return ease(unit(Math.min(x - 35, WIDTH - 35 - x, y - 35, HEIGHT - 35 - y) / 70));
}

function Spotlight({stop, focus, point, brightness = 1}) {
  const {opacity} = focus;
  const [left, top] = [104, 182 + (1 - opacity) * 18];
  return <div style={{position: 'absolute', inset: 0, opacity}}>
    <div style={{position: 'absolute', inset: 0, background:
      'linear-gradient(109deg, #0c292bd6 0%, #12363265 36%, #10303206 66%)'}}/>
    {stop.art?.cleanAlpha && <svg width="0" height="0" style={{position: 'absolute'}}>
      <defs><filter id="landmark-alpha" colorInterpolationFilters="sRGB">
        <feComponentTransfer><feFuncA type="linear" slope="12" intercept="-10.8"/></feComponentTransfer>
      </filter></defs>
    </svg>}
    {stop.art && <Img src={staticFile(`art/${stop.art.file}`)} style={{
      position: 'absolute', left: clamp(point[0] + 35, 1040, 1355) - stop.art.width / 2,
      top: stop.art.bottom - stop.art.height + (1 - opacity) * 32,
      width: stop.art.width, height: stop.art.height, objectFit: 'contain',
      filter: `${stop.art.cleanAlpha ? 'url(#landmark-alpha) ' : ''}brightness(${brightness}) drop-shadow(0 34px 24px #07252899)`,
    }}/>}
    <div style={{position: 'absolute', left, top, textShadow: '0 3px 22px #132b29a0'}}>
      <div style={{width: 45, height: 2, marginBottom: 21, backgroundColor: '#a3f4da'}}/>
      {stop.when && <div style={{fontSize: 22, color: '#b8f0dc', letterSpacing: 2.2, marginBottom: 14}}>{stop.when}</div>}
      <div style={{fontFamily: SERIF, fontSize: stop.name.length > 7 ? 64 : stop.name.length > 4 ? 78 : 87, lineHeight: 1.22, letterSpacing: 7, fontWeight: 580}}>{stop.name}</div>
      <div style={{fontSize: 25, marginTop: 19, letterSpacing: 2.2, color: '#def4ec'}}>{stop.detail}</div>
      {stop.extra && <div style={{fontSize: 20, marginTop: 15, letterSpacing: 1.05, color: '#def4eccf'}}>{stop.extra}</div>}
    </div>
    {stop.art && <div style={{position: 'absolute', left: 106, bottom: 103, color: '#e0f2e7', fontSize: 17, letterSpacing: 2}}>AI 景点插画</div>}
  </div>;
}

export {WIDTH, HEIGHT, FPS, SERIF, SANS, WHITE, clamp, unit, phase, ease, easeBetween, lerp, drawMap, atDistance, driveProgress, blendPose, travellingPose, camera, MapLayer, Vehicle, screenEdge, Spotlight};
