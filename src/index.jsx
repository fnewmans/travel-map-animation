import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';
import maps from '../map-data/scenes.json';
import {WIDTH, HEIGHT, FPS, SANS, WHITE, easeBetween, drawMap, driveProgress, blendPose, travellingPose, camera, MapLayer, Vehicle, screenEdge, Spotlight} from './atlas';

const DURATION = 19;

const scenes = {
  d4: {
    day: '04',
    overview: [720, 498, 1.34, 0],
    pullBack: 15.65,
    legs: [
      {from: 3.12, to: 7.36, zoom: 2.16, roll: -5, tint: '#61e5ce', subtitle: '沿山路前往贾登峪'},
      {from: 8.98, to: 13.02, zoom: 2.48, roll: 4, tint: '#b8f49b', subtitle: '搭乘区间车进入喀纳斯', shuttle: true},
    ],
    stops: [
      {name: '禾木村', detail: '木屋、白桦与禾木河', offset: [-92, -39, 2.64, -4], label: [-2, -27],
        art: {file: 'hemu.png', width: 1120, height: 560, bottom: 836}},
      {name: '贾登峪', detail: '换乘景区区间车', offset: [-83, -30, 3.27, 6], label: [4, 32]},
      {name: '喀纳斯村', detail: '沿喀纳斯河进村，入住小木屋', offset: [-65, -55, 3.04, -6], label: [-1, -28]},
    ],
  },
  d7: {
    day: '07',
    overview: [717, 513, 1.24, 0],
    pullBack: 15.55,
    legs: [
      {from: 2.45, to: 4.52, zoom: 2.9, roll: -5, tint: '#b8f49b', subtitle: '从赛里木湖南门驶向果子沟'},
      {from: 7.20, to: 12.84, zoom: 2.15, roll: 5, tint: '#61e5ce', subtitle: '沿公路驶向伊宁'},
    ],
    stops: [
      {name: '赛里木湖', mapName: '赛里木湖南门', detail: '二进赛湖，沿湖拍摄跟车片段',
        offset: [-74, -89, 2.44, -5], label: [-47, -23]},
      {name: '果子沟大桥', detail: '沿连霍高速穿过天山峡谷', offset: [-96, -22, 3.15, 7], label: [57, 27],
        art: {file: 'guozigou.png', width: 1002, height: 668, bottom: 932}},
      {name: '伊宁六星街', detail: '六条街巷从中心向外延伸', offset: [-99, -29, 3.30, -4], label: [0, -29],
        art: {file: 'liuxing.png', width: 1020, height: 680, bottom: 928, cleanAlpha: true}},
    ],
  },
};

const drawings = Object.fromEntries(Object.entries(maps).map(([id, map]) => [id, drawMap(map)]));

function cameraPose(t, scene, drawing) {
  const [first, second] = scene.legs;
  const poses = scene.stops.map(({offset: [x, y, zoom, roll]}, i) => [
    x + drawing.stops[i][0], y + drawing.stops[i][1], zoom, roll,
  ]);
  if (t < first.from) return blendPose(scene.overview, poses[0], easeBetween(t, 0, 1.3));
  if (t < first.to) return travellingPose(t, drawing.routes[0], first, poses[0], poses[1]);
  if (t < second.from) return poses[1];
  if (t < second.to) return travellingPose(t, drawing.routes[1], second, poses[1], poses[2]);
  return blendPose(poses[2], scene.overview, easeBetween(t, scene.pullBack, 18.25));
}

function MapLabels({scene, drawing, view, focus, active, progress, t}) {
  return <svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', overflow: 'hidden'}}>
    {drawing.context.map(({name, xy}) => {
      const p = view.screen(xy);
      const covered = focus && scene.stops[focus.i].name === name;
      return <text key={name} x={p[0]} y={p[1]} textAnchor="middle" fontSize="23" fontWeight="500"
        letterSpacing="1.5" fill="#dcf6ed" opacity={screenEdge(p) * (covered ? .15 : .75)}
        style={{paintOrder: 'stroke', stroke: '#244a4580', strokeWidth: 3.5}}>{name}</text>;
    })}
    {scene.stops.map((stop, i) => {
      const p = view.screen(drawing.stops[i]);
      const weight = focus?.i === i ? focus.opacity : 0;
      const shown = screenEdge(p);
      const reached = i === 0 || progress[i - 1] > .995;
      const [dx, dy] = stop.label;
      return <g key={stop.name} transform={`translate(${p[0]} ${p[1]})`} opacity={shown * (reached ? 1 : .78)}>
        {weight > 0 && <circle r={14 + (t % 1.6) * 7} fill="none" stroke="#c0fff0" strokeWidth="1.4"
          opacity={.42 * weight * (1 - (t % 1.6) / 1.6)}/>}
        <circle r={weight > .55 ? 8 : 6} fill="#79e7d5" stroke="#f5fff1" strokeWidth="1.7"/>
        <text x={dx} y={dy} textAnchor="middle" fill={WHITE} fontWeight="650" fontSize="24"
          opacity={1 - weight}
          style={{paintOrder: 'stroke', stroke: '#163d35', strokeWidth: 4.2, strokeLinejoin: 'round'}}>
          {stop.mapName ?? stop.name}
        </text>
      </g>;
    })}
    {active !== -1 && <Vehicle route={drawing.routes[active]} leg={scene.legs[active]} progress={progress[active]} view={view}
      opacity={easeBetween(t, scene.legs[active].from, scene.legs[active].from + .3) *
        (1 - easeBetween(t, scene.legs[active].to - .26, scene.legs[active].to))} />}
  </svg>;
}

function stopFocus(t, scene) {
  const [first, second] = scene.legs;
  const beats = [[.12, .82, first.from - .14, first.from + .39],
    [first.to - .29, first.to + .25, second.from - .15, second.from + .36],
    [second.to - .23, second.to + .32, scene.pullBack, scene.pullBack + .64]];
  for (const [i, [inStart, inEnd, outStart, outEnd]] of beats.entries()) {
    const opacity = easeBetween(t, inStart, inEnd) * (1 - easeBetween(t, outStart, outEnd));
    if (opacity > 0) return {i, opacity};
  }
  return null;
}

function Sample({id}) {
  const t = useCurrentFrame() / FPS;
  const scene = scenes[id];
  const drawing = drawings[id];
  const progress = scene.legs.map(leg => driveProgress(t, leg));
  const active = scene.legs.findIndex(({from, to}) => t >= from && t < to);
  const view = camera(cameraPose(t, scene, drawing));
  const focus = stopFocus(t, scene);
  const fullTrip = easeBetween(t, 16.55, 17.9);
  const subtitleOpacity = active === -1 ? 0 : easeBetween(t, scene.legs[active].from + .35, scene.legs[active].from + .7) *
    (1 - easeBetween(t, scene.legs[active].to - .57, scene.legs[active].to - .24));

  return <AbsoluteFill style={{background: '#345d52', color: WHITE, fontFamily: SANS, overflow: 'hidden'}}>
    <MapLayer id={id} scene={scene} drawing={drawing} view={view} progress={progress}/>
    <div style={{position: 'absolute', inset: 0, background:
      'linear-gradient(180deg, #0b252975 0%, #0b252900 18%, #0b252900 71%, #0b2529a0 100%)'}}/>
    <MapLabels scene={scene} drawing={drawing} view={view} focus={focus} active={active} progress={progress} t={t}/>
    {focus && <Spotlight stop={scene.stops[focus.i]} focus={focus} point={view.screen(drawing.stops[focus.i])}/>}
    <div style={{position: 'absolute', left: 103, top: 66, color: '#edfdf3', fontSize: 25,
      letterSpacing: 3, fontWeight: 550, textShadow: '0 2px 12px #123731'}}>
      北疆环线 <span style={{opacity: .55, margin: '0 9px'}}>／</span> 第 {scene.day} 天
    </div>
    <div style={{position: 'absolute', right: 96, top: 61, color: '#edfdf3', fontSize: 17, textAlign: 'center',
      lineHeight: 1.7, textShadow: '0 2px 9px #123731'}}>
      <div>N</div>
      <svg width="18" height="25" style={{transform: `rotate(${view.roll}deg)`}}>
        <path d="M9 1 16 21 9 17 2 21Z" fill="#d4eee6" />
      </svg>
    </div>
    {active !== -1 && <div style={{position: 'absolute', left: 107, bottom: 111, opacity: subtitleOpacity,
      display: 'flex', alignItems: 'center', gap: 18, letterSpacing: 1.4, fontSize: 25, textShadow: '0 2px 14px #0c2424'}}>
      <span style={{width: 33, height: 2, background: scene.legs[active].tint}}/>{scene.legs[active].subtitle}
    </div>}
    {fullTrip > 0 && <div style={{position: 'absolute', left: 105, bottom: 101, opacity: fullTrip, letterSpacing: 1.8,
      fontSize: 25, fontWeight: 580, textShadow: '0 2px 14px #0c2424'}}>
      {scene.stops.map(stop => stop.name).join('  →  ')}
      {id === 'd7' && <div style={{fontSize: 17, fontWeight: 450, marginTop: 10, color: '#d6eae1'}}>薰衣草园为花期安排</div>}
    </div>}
    <div style={{position: 'absolute', left: 104, right: 95, bottom: 39, display: 'flex', justifyContent: 'space-between',
      color: '#e1f0e9', fontSize: 14, textShadow: '0 2px 8px #0b2424', letterSpacing: .15}}>
      <span>按公开路网模拟行程</span>
      <span>© OpenStreetMap contributors · openstreetmap.org/copyright · Terrain: Mapzen / USGS</span>
    </div>
  </AbsoluteFill>;
}

function Root() {
  return <>{Object.keys(scenes).map(id => <Composition key={id} id={`north-${id}`} component={Sample}
    width={WIDTH} height={HEIGHT} fps={FPS} durationInFrames={DURATION * FPS} defaultProps={{id}}/>)}</>;
}

registerRoot(Root);
