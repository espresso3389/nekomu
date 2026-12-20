function focusMode(on) {
  overview = !on;
  if (on) {
    const route = selected.place?.route || selected.reserved?.route;
    camAngle = route ? (route === wallSteps ? 1.32 : tower.rotation.y - 1.32) : selected.dir - 0.69;
    elev = 0.285;
    zoom = 1.33;
  } else {
    wideAngle = 0.37;
    wideElev = 0.73;
    wideZoom = 1;
  }
  $('all').classList.toggle('active', !on);
  $('one').classList.toggle('active', on);
  if (!catPicker.hidden) framePet();
  still = 0;
}
function pause(v) {
  paused = v;
  still = 0;
  $('pause').title = tr(v ? '再開' : '一時停止');
  $('pause').setAttribute('aria-label', $('pause').title);
  $('pause').classList.toggle('paused', v);
  keys.clear();
  status();
}
function markGoal(position) {
  if (uiHidden) return;
  markTime = t;
  mark.visible = true;
  mark.position.copy(position);
  mark.position.y += 0.007;
}
function doAction(id, point) {
  let c = selected;
  if (!plannedCats.length) return notify('お出かけ中');
  if (id === 'tunnel' && !playTunnel.item) {
    const data = addTunnel(homeLayout, roomSize, true);
    if (!data) return notify('トンネルを置ける広さを確保してください。');
    const error = saveLayout({ ...homeLayouts, [roomSize.id]: data }, inspectLayout(data));
    if (error) return notify(error);
  }
  const route = id === 'tower' ? platforms : id === 'wallSteps' ? wallSteps : null;
  if (id === 'sofa') {
    // Check before interrupting a nap or a climb. A full sofa is not a shelf request.
    const freeSeat = (s) => c.place === s || c.reserved === s || available(s);
    if (!freeSeat(point)) point = spots.find(freeSeat);
    if (!point) return notify('ソファは満席です');
  }
  // Give feedback immediately, even if the command must wait for a landing.
  if (point && (route || id === 'sofa')) markGoal(point.top);
  pause(false);
  latest = t;
  // A delayed invitation must not take over a newer command.
  waitingToy = null;
  if (id === 'tunnel' && point.kind === 'squeeze' && c.tube?.nest?.length === 2) {
    const plan = c.tube;
    if (!tunnelCompanions(c, plan.rig, true).some(o => joinNest(plan, o)))
      notify('今は2匹で添い寝します');
    return;
  }
  if (id === 'ball' || id === 'mouse') {
    dropBallFromSky(id === 'mouse');
    status();
    return;
  }
  if (id === 'punch') {
    dropVisitorFromSky();
    status();
    return;
  }
  if (id === 'feed' || id === 'milk') {
    serveMeal(id === 'feed' ? foodDrop : milkDrop);
    status();
    return;
  }
  if (id === 'newPlush' || (id === 'plush' && c.favoritePlush?.kind !== point)) {
    const amount = Math.min(toySpace(),id === 'newPlush' ? Number($('toyAmount').value) || 1 : 1);
    for (let i=0; i<amount; i++) dropPlushFromSky(point);
    status();
    return;
  }
  function command() {
    if (!cats.includes(c)) return;
    if (leaveTube(c, command)) return;
    if (id === 'sleep' && c.mode !== 'plushDrop' && (c.plush || c.mode === 'tug')) return napWithPlush(c);
    if (id === 'sleep' && c.sleepPlan) {
      // Extend the nap without rewinding a turn or rerolling a fall.
      const until = t - c.since + c.sleepPlan.duration;
      const last = c.sleepPlan.poses?.at(-1);
      if (last) last.length += until - c.timer;
      c.timer = until;
      return;
    }
    if (id === 'sleep' && (c.place?.route || c.reserved?.route)) return;
    if (c.flight) {
      c.queue = command;
      return;
    }
    if (atShoji(c) && c.p.y > 0) {
      c.clawSite.afterLanding = command;
      return;
    }
    if (tucked(c)) {
      if (id === 'sleep' && c.mode !== 'boxout') {
        c.leaveEarly = false;
        c.afterDen = null;
        if (c.mode === 'boxsleep') c.since = t;
        return;
      }
      exitDen(c, id === 'box' ? null : command);
      return;
    }
    if (id === 'knock') {
      if (point.state === 'repair') return notify('小物が元に戻っています');
      if (point.state === 'falling' || point.state === 'down') return notify('落ち着くまで少し待ってね');
      if (c.place !== point.spot && c.reserved !== point.spot && !available(point.spot))
        return notify(tr('この{0}は使用中です', tr(shelfName())));
    }
    if (id === 'mat' && ((workArea.owner && workArea.owner !== c) || !clear(workArea.sitPoint, 0.44, c)))
      return notify('敷物の上はほかの猫が使っています');
    if (putDownBeforeCommand(c, command)) return;
    disconnect(c);
    if (id === 'spar' && tryPrank(c, true)) return;
    if (id === 'sleep') return c.place ? highNap(c) : startFloorNap(c, { manual: true });
    if ((id === 'loaf' && c.place?.shelf) || ((id === 'loaf' || id === 'sideSit') && spots.includes(c.place))) {
      // A request made on landing should still let the cat turn away from the backrest.
      if (abs(ang(yaw(c.p, c.place.base) - c.dir)) > 0.12) return restAtGoal(c, id);
      return settleOnFurniture(c, id);
    }
    if (id === 'claw' && (!c.place || (point === 'cushion' && spots.includes(c.place)))) {
      if (!seekClaws(c, point)) {
        act(c, c.place ? 'perch' : 'wait', 1.2);
        return notify('ここでは今、爪とぎができません');
      }
      if (c === selected) {
        focusMode(true);
        camAngle = point === 'floor' ? -2.13 : point === 'wall' ? -0.77 :
          point === 'cushion' ? sofaGroup.rotation.y :
          (point === 'sofa' ? sofaGroup : tower).rotation.y - 0.46;
        elev = point === 'floor' ? 0.64 : point === 'cushion' ? 0.39 : 0.24;
      }
      return;
    }
    if (id === 'knock' && (!c.place || c.place === point.spot)) {
      if (point.state === 'spent') resetProps(point);
      if (c.place) startKnock(c, point);
      else jumpUp(c, point.spot, (cat) => startKnock(cat, point));
      watchShelf(c, point.spot);
      if (c === selected) camAngle = point.spot.shelf.rotation.y - point.side * 0.61;
      return;
    }
    if (id === 'shelf' && c.place?.shelf) return drop(c);
    if (id === 'sofa' && c.place === point) {
      if (c.mode === 'perch') c.restAfterWatch ??= 'auto';
      else if (!restingOnFurniture(c)) restAtGoal(c);
      return;
    }
    if (route && c.place?.route === route) {
      if (!point) return leaveSteps(c, true);
      if (!changeStep(c, point)) notify('下の段にほかの猫がいます');
      return;
    }
    if (c.place) {
      drop(c);
      if (id !== 'jump' && !(id === 'bed' && c.place === bedSpot)) c.queue = command;
      return;
    }
    if (id === 'tunnel') {
      if (!seekTunnel(c, point.kind, playTunnel, null, point.entry, point.kind !== 'auto')) {
        act(c, 'wait', 0.8);
        return notify('今はトンネルが混み合っています');
      }
      if (tubePairs.includes(point.kind) && !c.tube?.friend && !c.tube?.rider)
        notify('遊べる相手がいないので、ひとりで遊びます');
      else if (point.kind === 'squeeze' && !c.tube?.nest?.[2])
        notify('今は2匹で添い寝します');
      if (c === selected) {
        focusMode(true);
        const kind = c.tube?.kind ?? point.kind;
        camAngle = (c.tube?.dir ?? playTunnel.dir) + (['tease', 'rest', 'duo'].includes(kind) ? 2.18 :
          kind === 'pop' ? 0.62 : 1.01);
        elev = c.tube?.nest ? 0.03 : 0.29;
        if (c.tube?.nest) camAngle = c.tube.dir + 0.14;
      }
      return;
    }
    if (id === 'shoji') {
      if (!seekShoji(c, point.action, point.target)) {
        act(c, 'wait', 0.8);
        return notify('今は手の届く障子紙がありません');
      }
      if (c === selected) {
        focusMode(true);
        const site = c.clawSite;
        camAngle = shojiAngle(site);
        elev = 0.14;
      }
      return;
    }
    if (id === 'sofa') {
      // Recheck the seat in case it was taken during a queued descent.
      if (!jumpUp(c, point)) notify('この席は使用中です');
      return;
    }
    if (id === 'shelf') {
      if (!jumpUp(c, 'shelf')) return notify(tr('この{0}は使用中です', tr(shelfName())));
      watchShelf(c, c.reserved);
    }
    if (route) {
      if (!visitSteps(c, route, true, point)) {
        act(c, 'wait', 1);
        return notify(route === wallSteps ? '壁の階段は使用中です' : '別の猫がタワーを登っています');
      }
      if (!point) {
        focusMode(true);
        elev = 0.3;
      }
    }
    if (id === 'watchWindow') {
      if (!visitWindow(c)) {
        act(c, 'wait', 1.2);
        return notify('窓辺はほかの猫が使っています');
      }
      focusMode(true);
      camAngle = windowSubject() === 'rain' ? 0.78 : 0.32;
      elev = windowSubject() === 'rain' ? 0.25 : 0.05;
    }
    if (id === 'plush') offerPlush(c, point);
    if (id === 'wand' || id === 'flick') {
      focusMode(true);
      camAngle = c.dir - (id === 'wand' ? 0.64 : 0.86);
      elev = 0.21;
      startWand(c, id);
    }
    if (id === 'box' && !seekBox(c, point)) {
      act(c, 'wait', 1.7);
      notify('この箱は使用中です');
    }
    if (id === 'jump' && !jumpUp(c)) notify('高い場所は使用中です');
    if (id === 'bed' && !visitBed(c)) notify(tr('{0}は使用中です', tr(bedName())));
    if (id === 'mat') {
      visitMat(c);
      markGoal(workArea.sitPoint);
    }
    if (id === 'drinkPuddle') {
      if (!drinkPuddle(c)) notify('こぼれた水はもうありません');
    }
    if (id === 'pet') {
      startHand(c);
      if (t >= (c.voiceUntil || 0)) speak(c, c.petHand?.inPlace ? 'purr' : 'trill');
      $('heart')
        .getAnimations()
        .forEach((a) => a.cancel());
      $('heart').animate(
        [
          { opacity: 0, transform: 'translateY(10px) scale(.5)' },
          { opacity: 1, offset: 0.25, transform: 'scale(1.12)' },
          { opacity: 0, transform: 'translateY(-64px) scale(.9)' },
        ],
        { duration: 1400 },
      );
    }
    if (id === 'listen' || id === 'roll' || id === 'tail' || id === 'loaf' || id === 'sideSit') {
      focusMode(true);
      const side = c.id % 2 ? -1 : 1;
      camAngle =
        c.dir +
        side * (id === 'tail' ? 1.71 : id === 'roll' ? 0.89 : id === 'sideSit' ? 0.92 : id === 'loaf' ? 0.58 : 0.77);
      elev = id === 'roll' ? 0.68 : id === 'sideSit' ? 0.38 : id === 'loaf' ? 0.34 : 0.36;
      if (id === 'tail') {
        act(c, 'tail', 5.6);
        c.heading = c.dir;
      } else act(c, id, id === 'listen' ? 7.4 : 0);
    }
    if (id === 'wash') act(c, 'wash', 4.7);
    if (id === 'scratch') act(c, 'scratch', 3.65);
    if (id === 'stretch') act(c, 'stretch', 4.8);
    if (id === 'sprint') beam(c);
    if (id === 'walk') {
      go(c, point);
      c.guided = true;
      markGoal(c.goal);
    }
    if (id === 'call') {
      go(c, choose(c, 0.87, overview ? wideAngle : camAngle), 'call');
      if (t >= (c.voiceUntil || 0)) speak(c, 'meow', true);
    }
    if (['groom', 'spar', 'pursue'].includes(id)) {
      if (!pair(c, id, true)) {
        if (id === 'groom') act(c, 'wash', 4.7);
        else {
          act(c, 'wait', 1.6);
          notify('遊べる相手が近くにいません');
        }
      }
    }
  }
  command();
  status();
}
let timeout;
function notify(msg) {
  $('toast').textContent = tr(msg);
  $('toast').hidden = false;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($('toast').hidden = true), 2100);
}
function status() {
  const present = residents();
  const pending = passenger || lastResident || plannedCats.length !== cats.length || present !== plannedCats.length;
  const traffic = $('traffic');
  traffic.hidden = !pending;
  if (pending) {
    const direction = passenger ? passenger.mode === 'enter' : lastResident || plannedCats.length > present;
    const text = (paused ? tr('再開後に') : '') + (direction ? tr('入室') : tr('退室')) + (paused ? '' : tr('中')) +
      tr('　現在 ') + catCount(cats.length - (passenger?.mode === 'enter' ? 1 : 0));
    if (traffic.textContent !== text) traffic.textContent = text;
  }
  $('prev').disabled = $('next').disabled = present < 2;
  let c = selected,
    msg = paused ? '一時停止中' : climateLabel(c) || socialLabel(c) || labels[c.mode];
  if (c.sleepPlan?.poses && msg === labels.nap) {
    const posture = c.sleepPlan.poses.find((p) => t - c.since < p.start + p.length);
    msg = posture?.kind === 'sleepBack' ? '仰向けでお昼寝' : 'のびのびお昼寝';
  }
  if (c.mode === 'chase' && mouseMode) msg = 'ネズミを追跡中';
  if (!paused && c.mode === 'bonk') {
    const { kind, prop } = c.bonk;
    msg = tr(kind === 'angry' ? '{0}が当たってお怒り' :
      kind === 'startled' ? '{0}が当たってびっくり！' : 'いたっ！{0}が当たった', tr(prop.title));
  }
  if (c.mode === 'interfere' && c.interfere?.kind === 'cut') msg = '目の前に座り込んでいます';
  if (c.mode === 'wand' && c.nuzzle > 0.7) msg = '頬をすりすり';
  if (!paused && c.petHand) msg = c.handUrge > 0.25 ? 'もっとなでて' : c.handPress > 0.25 ? 'うっとり' : 'ごきげん';
  if (c.mode === 'flick' && c.feather?.stroke?.hit) msg = '羽根に猫パンチ！';
  if (c.mode === 'climb' && c.reserved?.shelf) msg = tr('{0}に向かっています', tr(shelfName()));
  if (c.mode === 'clawWalk' || c.mode === 'clawTurn') msg = tr('{0}で爪とぎの準備', tr(c.clawSite.title));
  if (c.mode === 'claw') {
    const site = c.clawSite;
    msg = c.clawRip && site.torn ? tr('あっ、') + tr(site.title) + tr('が破れた！') : tr('{0}で爪とぎ中', tr(site.title));
  }
  if (atShoji(c)) {
    const site = c.clawSite;
    msg = c.mode === 'clawWalk' ? '障子を狙っています' :
      site.pass ? '歩きながら横から猫パンチ！' :
      site.action === 'face' ? (site.torn ? '障子の向こうをのぞいています' : '障子に顔を近づけています') :
      site.torn ? 'あっ、障子が破れた！' : site.action === 'jump' ? '障子に跳びつきます' : '障子によじ登っています';
  }
  if (c.mode === 'climb' && c.reserved?.route)
    msg = c.reserved.route === wallSteps ? '壁の階段へ向かっています' : '猫タワーへ向かっています';
  if (c.mode === 'perch' && c.place?.shelf) msg = tr('{0}の上でひと休み', tr(shelfName()));
  if (c.mode === 'perch' && spots.includes(c.place)) msg = 'ソファでひと休み';
  if (c.place && c.mode === 'loaf') msg = c.place.shelf ? tr('{0}の上で香箱座り', tr(shelfName())) : 'ソファで香箱座り';
  if (c.place && c.mode === 'sideSit') msg = 'ソファでのんびり';
  if (c.mode === 'perch' && c.place?.route)
    msg = tr('{0}の{1}段目でひと休み', tr(c.place.route === wallSteps ? '壁の階段' : '猫タワー'), c.place.level + 1);
  if (c.mode === 'highNap' && !c.place.route)
    msg = c.place === bedSpot ? tr('{0}でお昼寝', tr(bedName())) : c.place.shelf ? tr('{0}の上でお昼寝', tr(shelfName())) : 'ソファでお昼寝';
  if (c.mode === 'climbStep' && c.place === c.place.route.at(-1)) msg = '寝る向きを決めています';
  if (c.mode === 'descendStep' && !c.place.level) msg = '床を見下ろしています';
  if (c.mode === 'knock') {
    const prop = c.knockProp;
    const bump = c.knockStyle === 'bump';
    msg =
      prop.state === 'ready'
        ? tr(bump ? '{0}に体をすりすり' : '{0}をちょいちょい', tr(prop.title))
        : prop.state === 'falling'
          ? bump ? tr('{0}に体をぶつけた！', tr(prop.title)) : tr(prop.title) + tr('が落ちた！')
          : prop.id === 'toy'
            ? '転がるひよこをじーっ'
            : prop.id === 'vase'
              ? '花瓶が倒れて水がこぼれた！'
              : tr(prop.title) + tr('が壊れた！');
  }
  if (c.drinkTarget === 'puddle') {
    if (c.mode === 'drinkwalk') msg = 'こぼれた水へ向かっています';
    if (c.mode === 'drink') msg = 'こぼれた水をぺろぺろ';
  } else if (c.mode === 'drink' && msg === labels.drink) msg = 'ミルクをぺろぺろ';
  if (c.mode === 'air')
    msg =
      c.flight?.style === 'pounce'
        ? '飛びかかり！'
        : c.flight?.style === 'down'
          ? '飛び降り！'
          : 'ジャンプ！';
  if (c.flight?.slip) msg = c.mode === 'air' ? '足を滑らせた！' : 'くるっと着地';
  if (c.flight?.napSlip && c.mode === 'air') msg = '寝返りで落ちた！';
  if (c.flight?.style === 'stepDown') msg = '一段ずつ降りています';
  else if (c.flight?.bridge) msg = '最後の段によじ登っています';
  if (c.mode === 'highNap' && c.partner?.mode === 'reachBed') {
    const guard = defendBed(c);
    if (guard.swat > 0) msg = '寝たまま前足でお断り';
    else if (guard.wake > 0) msg = '顔を上げて様子見';
  } else if (c.mode === 'reachBed') {
    if (reachAge(c) > 0.73) msg = 'おっと、猫パンチ！';
  } else if (c.partner && guardsRest(c)) {
    if (c.partner.mode === 'tease') {
      const reply = teaseFrame(c.partner, t - c.partner.since);
      if (reply.angry) msg = '怒って叩き返す';
      else if (reply.swat > 0.1) msg = '寝たまま前足でお断り';
    }
  } else if (c.partner && c.social === 'tease') {
    if (c.visitPlan?.style === 'burst') {
      const age = t - c.since;
      msg = teaseFrame(c, age).angry ? '反撃をかわす' : flurryPhase(c.visitPlan, age);
    } else if (c.visitPlan?.style === 'tiptoe') msg = '逃げ腰でそっとつつく';
    else msg = tr(c.mode === 'meet' ? '{0}のそばへ' : '{0}にちょっかい', displayName(c.partner));
  } else if (c.pursuit?.outcome) {
    msg = c.mode === 'flee' ? '怒られて逃げています' : tr('{0}を追い払っています', displayName(c.partner));
  } else if (c.groomPlan?.returning) {
    msg = c.lead ? 'お返しの毛づくろい' : 'お返しに舐めてもらっています';
  } else if (c.partner)
    msg = tr('{0}と{1}', displayName(c.partner), tr({
        meet: '合流中',
        spar: '小競り合い',
        pursue: '追いっこ',
        flee: '追いっこ',
        groom: '毛づくろい',
        groomed: '毛づくろい',
      }[c.mode] || '遊んでいます'));
  if (c.sparPlan || c.skirmish || c.wrestle) msg = sparCue(c);
  if (c.foodFight && c.partner) msg = mealLabel(c);
  if (c.mode === 'plushSearch')
    msg = c.plush.found ? 'お気に入りを探し中' : tr('{0}を見つけた！', tr(plushNames[c.plush.kind]));
  if (c.mode === 'plushPick') msg = c.plush.napRequested ? '一緒に寝ようね' :
    c.plush.found ? 'お気に入りを見つけた！' : tr('{0}のぬいぐるみだ！', tr(plushNames[c.plush.kind]));
  if (c.mode === 'plushNap') msg = tr('{0}を抱いてすやすや', tr(c.plush.side ? '切れ端' : plushNames[c.plush.kind]));
  if (c.mode === 'carry' || (c.mode === 'meet' && c.plush))
    msg = tr('{0}をくわえてお散歩', tr(c.plush.side ? '切れ端' : plushNames[c.plush.kind]));
  if (c.mode === 'tug') msg = tr('{0}と引っぱりっこ！', displayName(c.partner));
  if (c.mode === 'plushRecoil') msg = c.plush?.side ? 'あっ、破れた！' : 'ぬいぐるみを手に入れた！';
  if (c.snatch && t - c.snatch.since >= c.snatch.wait) {
    if (c.snatching) msg = tr('{0}のぬいぐるみを狙っています', displayName(c.partner));
    if (t - c.snatch.since >= c.snatch.hit - 0.06) {
      if (c.snatch.outcome === 'dodge') msg = c.snatching ? 'あっ、空振り！' : 'ひらりとかわした！';
      if (c.snatch.outcome === 'counter') msg = c.snatching ? '叩き返された！' : '猫パンチで反撃！';
    }
  }
  if (c.getaway) msg = 'ぬいぐるみをくわえて逃走中！';
  if (c.prank?.a === c) {
    if (c.prank.phase === 'swoop') msg = '上から飛びかかる！';
    if (c.prank.phase === 'approach') msg = tr('{0}のそばへこっそり', displayName(c.partner));
    if (c.prank.phase === 'spring') msg = '下から猫パンチ！';
  }
  if (c.prank?.fall && c.flight?.slip) msg = c.prank.fall === 'both' ? '二匹で落ちた！' : 'おっと、足が滑った！';
  if (c.mode === 'punch')
    msg =
      t - c.since < 0.88
        ? '何だろう？'
        : t - c.since < 1.22
          ? 'ちょん…'
          : t - c.since < 2.24
            ? '様子を見ています'
            : t - c.since < 3.75
              ? '上からぽんぽん'
              : t - c.since < 4.23
                ? 'じっと観察'
                : '横からちょいちょい';
  if (c.tube || c.reserved?.tunnel || (c.place?.tunnel && c.mode === 'perch')) msg = tubeCaption(c);
  if (watchingSurprise(c)) msg = surpriseLabels[surprises.current.kind];
  let boxLabel = tr(tucked(c) ? '箱から出る' : '箱に入る');
  if ($('boxText').textContent !== boxLabel) $('boxText').textContent = boxLabel;
  if (paused) msg = '一時停止中';
  msg = tr(msg);
  if (!plannedCats.length) msg = tr('お出かけ中');
  else if (guestOf(c.id)) msg = tr('よその猫') + ' · ' + msg;
  if ($('state').textContent !== msg) $('state').textContent = msg;
  refreshPicker();
  $('findFavorite').hidden = !c.favoritePlush;
  if ($('toyAmount').closest('details').open) showToySpace();
  for (let b of actionButtons) {
    b.classList.toggle(
      'on',
      b.dataset.mode.split(' ').includes(c.mode) || (c.mode === 'meet' && b.id === c.social),
    );
    if (b.id === 'mouse' || b.id === 'ball')
      b.classList.toggle('on', ballOwner === c && (b.id === 'mouse') === mouseMode);
    if (['spar', 'pursue'].includes(b.id)) b.disabled = present < 2;
  }
  let jumpLabel = tr(c.place === bedSpot ? '降りる' : c.place ? '飛び降り' : 'ジャンプ');
  if ($('jumpText').textContent !== jumpLabel) $('jumpText').textContent = jumpLabel;
}
let targetCam = V(),
  autoAngle = 0,
  resetView = true;
function view(dt) {
  let c = selected,
    p = c.p,
    aspect = camera.aspect;
  let a = overview ? wideAngle : camAngle,
    focus = V(),
    rise,
    dist;
  const alongShoji = !fight && !overview && atShoji(c) && c.clawSite.pass;
  if (fight) {
    ({ focus, a, dist, rise } = fightView(aspect));
  } else if (overview) {
    let portrait = aspect < 0.9;
    rise = wideElev + (portrait ? 0.26 : 0);
    rise = cl(rise, 0.42, 1.5);
    let step = Math.abs(sin(a * 2));
    dist = wideZoom * max(4.64 + 4.69 * sin(rise) + 1.34 * step, (9.27 + 1.65 * step) / aspect);
    if (portrait) dist = max(dist, (11.35 / aspect) * wideZoom);
    if (roomSize !== roomSizes.standard) {
      // Include the near corners in perspective, even when looking diagonally
      // across the long side. Zoom still lets the user move in for a closer look.
      dist *= roomSize.travelScale;
      const cot = 1 / Math.tan(camera.fov * PI / 360);
      for (const x of [-roomSize.width / 2, roomSize.width / 2])
        for (const z of [-roomSize.depth / 2, roomSize.depth / 2]) {
          const near = x * sin(a) + z * cos(a);
          const across = x * cos(a) - z * sin(a);
          const fit = near * cos(rise) + cot * max(abs(across) / aspect, abs(near * sin(rise)));
          dist = max(dist, wideZoom * (fit + 0.32));
        }
    }
    focus.set(roomSize.x, 0.036, roomSize.z + 0.04);
  } else {
    focus
      .set(0, 0.188 - 0.081 * c.curl - 0.034 * c.bend + 0.018 * c.sit, 0.045)
      .applyQuaternion(c.root.quaternion)
      .multiplyScalar(c.size)
      .add(p);
    dist = zoom * max(1, 0.94 / aspect);
    if (c.plush || c.mode === 'tug') {
      focus.lerp(ahead(p, c.dir, 0.28 * c.size), 0.46);
      focus.y = 0.17;
    }
    if (c.mode === 'plushNap') {
      focus.lerp(ahead(p, c.dir, 0.08), 0.65 * c.recline);
    }
    if (c.partner) {
      const d = range(p, c.partner.p);
      const both = c.plush && c.mode === 'meet' ? sm(1.65, 0.9, d) : 1;
      focus.lerp(c.partner.p, both * 0.5 * min(1, 1.69 / max(0.001, d)));
      focus.y = mix(focus.y, 0.163 + (p.y + c.partner.p.y) / 2, both);
      dist = mix(dist, max(dist, (1 + min(1.8, d) * 1.24) * max(1, 1.2 / aspect)), both);
    }
    if (c === ballOwner) {
      let d = range(p, ball.position);
      focus.lerp(ball.position, 0.39 * min(1, 1.43 / max(0.01, d)));
      focus.y = max(0.15, focus.y);
      dist = max(dist, (1.21 + min(1.46, d) * 1.11) * max(1, 1.12 / aspect));
    }
    if (c === curious) {
      focus.lerp(visitor.position, 0.24);
      focus.y = 0.186;
    }
    if (c === foodOwner || c.mode === 'eat') {
      focus.lerp(food.position, 0.21);
      focus.y = 0.155;
      dist = max(dist, 1.38);
    }
    if (c === milkOwner || (c.mode === 'drink' && c.drinkTarget === 'milk')) {
      focus.lerp(milk.position, 0.21);
      focus.y = 0.145;
      dist = max(dist, 1.36);
    }
    if ((c.mode === 'drink' || c.mode === 'drinkwalk') && c.drinkTarget === 'puddle' && waterPuddle.active) {
      focus.lerp(waterPuddle.pos, 0.24);
      focus.y = 0.135;
      dist = max(dist, 1.42);
    }
    if (c.recline) focus.y -= 0.076 * c.recline;
    if (c.loaf) focus.y -= 0.058 * c.loaf;
    if (c === wandCat) {
      focus.lerp(tassel.getWorldPosition(V()), 0.31);
      focus.y = 0.238 * c.size;
      dist = max(dist, 1.28 * c.size);
    }
    if (c.mode === 'knock') {
      const prop = c.knockProp;
      const track = c.knockAt === null ? 0 : sm(1.16, 2.05, t - c.knockAt);
      const target = prop.group.getWorldPosition(V());
      focus.lerp(target, 0.37 + 0.15 * track);
      focus.y = mix(1.02, 0.43, track);
      dist = max(dist, (1.52 + track * (prop.id === 'toy' ? 2.48 : 1.76)) * max(1, 0.92 / aspect));
    }
    if (c.mode === 'tail') {
      focus.lerp(ahead(p, c.dir, -0.18), 0.34);
      focus.y = 0.27 * c.size;
      dist = max(dist, 1.6 * c.size);
    }
    const route = c.place?.route || c.reserved?.route || c.flight?.route;
    if (c.flight?.napSlip) {
      // Lead the fall slightly to keep the paws in view as the cat
      // accelerates. A wide view of the whole staircase hides the turn.
      if (c.mode === 'air') focus.y -= min(p.y, 0.39 * c.flight.progress);
      dist = max(dist, 2.08 * max(1, 1.08 / aspect));
    } else if (route) {
      if (c.mode === 'peek') focus.lerp(route.at(-1).top, 0.42);
      const watching = c.mode === 'peek' || c.partner;
      const asleep = c.mode === 'highNap' && !watching;
      const roll = asleep && c.rim ? c.rim.down * c.rim.weight : 0;
      if (roll) focus.copy(ahead(focus, yaw(c.place.top, c.place.base), napRim * c.rim.shift * c.rim.weight));
      if (!asleep && !watching) focus.lerp(route === wallSteps ? V(-3, 0.96, -0.32) : tower.localToWorld(V(-0.04, 0.96, 0.03)), 0.28);
      dist = max(dist, (asleep ? 1.14 + 0.64 * roll : watching ? 1.72 : 2.85) * max(1, 1.08 / aspect));
    } else if (c.flight || c.mode === 'climb' || c.mode === 'perch') {
      let spot = c.reserved || c.place;
      if (spot?.shelf && c.mode === 'perch') {
        dist = max(dist, 1.44);
      } else if (spot && c.mode !== 'climb') {
        focus.lerp(spot.base, 0.18);
        focus.y = mix(spot.shelf ? 0.68 : 0.42, focus.y, 0.57);
      }
      if (!spot?.shelf || c.mode !== 'perch') dist = max(dist, 2.29 * max(1, 1.12 / aspect));
    }
    dist = max(dist, (0.97 + 0.76 * c.actual) * max(1, 0.91 / aspect) * min(zoom / 1.3, 1));
    rise = elev + 0.13 * cl(dist - 1.25);
    if (c.mode === 'windowWatch' || c.mode === 'claw' || c.mode === 'clawTurn') {
      // Leave both subjects in the strip between the controls, even on a
      // landscape phone where the bars take up over half the screen.
      const top = document.querySelector('.bar').getBoundingClientRect().bottom;
      const bottom = $('extras').getBoundingClientRect().top ||
        document.querySelector('nav').getBoundingClientRect().top || innerHeight;
      const roomHeight = max(0.34, (bottom - top) / innerHeight);
      if (atShoji(c)) {
        const target = c.clawSite.center;
        focus.lerp(target, 0.36);
        if (c.clawSite.pass) focus.z = p.z + 0.08 * c.clawSite.pass.direction;
        focus.y = target.y * 0.51 + 0.06;
        dist = max(dist, (target.y + 0.37) * 1.62 / roomHeight);
        rise = elev;
      } else if (c.mode !== 'windowWatch') {
        const high = c.clawSite.center.y - p.y > 0.3;
        focus.lerp(c.clawSite.center, 0.23);
        dist = max(dist, (high ? 1.01 : 0.87) * c.size / roomHeight);
      } else if (c.windowKind === 'rain') {
        focus.lerp(gazeState(c).starePoint, 0.42);
        dist = max(dist, 0.73 / roomHeight);
      } else {
        const night = c.windowKind === 'sky';
        focus.lerp(windowPoint, 0.37);
        focus.y = night ? 1.04 : 0.66;
        dist = max(dist, (night ? 3.9 : 2.46) / roomHeight);
        rise = elev;
      }
      focus.y += (top + bottom - innerHeight) / innerHeight * dist * 0.33;
    }
    if (c.tube || c.reserved?.tunnel || c.place?.tunnel) {
      const weight = sm(2.1, 1.15, range(c.p, playTunnel.g.position));
      focus.lerp(playTunnel.g.position, weight * 0.59);
      if (c.tube?.friend) focus.lerp(c.tube.watch, weight * 0.17);
      focus.y = mix(focus.y, c.place || c.flight || c.tube?.kind === 'pop' ? 0.41 : 0.24, weight);
      dist = max(dist, weight * max(c.tube?.friend ? 2.83 : 2.59, 2.85 / aspect));
      if (c.tube?.nest && c.mode === 'tunnel') {
        focus.copy(tubePosition(c.tube, 0.32)).setY(0.262);
        rise = elev + 0.035;
        dist = max(1.66, 1.23 / aspect) * zoom / 1.3;
      }
    }
    if (tucked(c)) {
      rise = max(rise, 0.6 + 0.47 * c.curl);
      dist = max(dist, 1.07);
    }
    const stairs = [hallX - 0.04, stepBlock.right, -1.37, 0.81, route === wallSteps ? 0 : 1.63];
    let obstacles = cameraFurniture ? [
      stairs,
      ...cameraFurniture.map(([l, r, b, h, y, id]) => [l, r, b, h,
        id === 'tunnel' && (c.tube || c.reserved?.tunnel || c.place?.tunnel) ? 0 :
        id === 'tower' && route === platforms ? 0 : id === 'shelf' && c.place?.shelf ? 0.89 :
        id === 'sofa' && (c.place || c.flight?.style === 'up') ? 0.58 : y]),
    ] : [
      stairs,
      [0.64, 2.92, -2.56, -1.55, c.place || c.flight?.style === 'up' ? 0.58 : 1.02],
      [-0.6, 1.4, 2.16, 2.8, c.place?.shelf ? 0.89 : 1.31],
      [-2, -1.08, -2.62, -1.82, 1.14],
      [2.35, 3.3, 1.68, 2.58, 1.16],
      [2.55, 3.23, -0.51, 1.12, route === platforms ? 0 : 1.62],
    ];
    for (let d = 0.16; d < dist + 0.04; d += 0.06) {
      let X = focus.x + d * sin(a),
        Z = focus.z + d * cos(a);
      // For a distant view through the rear wall the cutaway below
      // already removes that wall. Tilting up would hide the window.
      if (Z > roomSize.front - 0.1 && (alongShoji || (c.mode === 'windowWatch' && dist > 2.33))) break;
      if (X < roomSize.left + 0.11 || X > roomSize.right - 0.11 ||
          Z < roomSize.back + 0.1 || Z > roomSize.front - 0.1) {
        rise = max(rise, Math.acos(cl((d - 0.09) / dist)));
        break;
      }
      for (let [l, r, b, h, y] of obstacles)
        if (X > l && X < r && Z > b && Z < h)
          rise = max(rise, min(atan2(y - focus.y, d), Math.acos(cl((d - 0.09) / dist))));
    }
  }
  let k = resetView ? 1 : 1 - Math.exp(-dt * 9);
  follow.lerp(focus, k);
  camDist = mix(camDist, dist, resetView ? 1 : 1 - Math.exp(-dt * (dist > camDist ? 8 : 5)));
  safeAngle = mix(safeAngle, rise, k);
  autoAngle += ang(a - autoAngle) * k;
  camera.position
    .set(sin(autoAngle) * cos(safeAngle), sin(safeAngle), cos(autoAngle) * cos(safeAngle))
    .multiplyScalar(camDist)
    .add(follow);
  camera.lookAt(follow);
  camera.updateMatrixWorld();
  if (fight) showFightImpact();
  resetView = false;
  // Keep the wall behind the sleeper when a narrow screen requires
  // a wider shot but the camera is still on the room side of the wall.
  const bySteps = !overview && (c.place?.route === wallSteps || c.flight?.route === wallSteps);
  const cutFront = alongShoji || camera.position.z >= roomSize.front - 0.08;
  for (let o of room.children) {
    if (o.userData.skip) continue;
    if (o.userData.inactive) {
      o.visible = false;
      continue;
    }
    // The short wall past the hall door belongs to the left wall. Its
    // centre can be close to the front edge, unlike the long beams above.
    const x = o.position.x,
      z = hallEnd.includes(o) ? roomSize.z : o.position.z;
    let near =
      (z > roomSize.front - 0.61 && camera.position.z > roomSize.front - 0.64) ||
      (z < roomSize.back + 0.33 && camera.position.z < roomSize.back + 0.35) ||
      (x > roomSize.right - 0.1 && camera.position.x > roomSize.right - 0.13) ||
      (x < roomSize.left + 0.58 && camera.position.x < roomSize.left + (bySteps ? 0.1 : 0.6));
    const frontWall = o === frontPanel || o === frontTrim || o === frontPrint || o === roomTrim.get(roomSize)?.front;
    o.visible = !(near && (camDist > 2.33 || (cutFront && frontWall)));
  }
  // The wall cutaway is based on the room edges. A relocated bed
  // or sofa near the camera must still be visible and tappable in overview.
  if (cameraFurniture && (overview || fight)) for (const f of roomPieces) f.group.visible = !!homeLayout[f.id];
  if (wallSteps.some((step) => !available(step))) wallShelves.visible = true;
  if ((overview && safeAngle > 0.6) || shelfSpots.some((spot) => !available(spot)) || shelfProps.some((p) => p.state === 'repair'))
    shelfSpots[0].shelf.visible = true;
  const crowd = cats.length > 20;
  let hairBudget = crowd ? 3 : Infinity;
  for (let a of cats) {
    let d = camera.position.distanceTo(a.p);
    let fine = isFighter(a) || d < (crowd ? 1.35 : 1.68) || (a === c && d < 3.55) || (a === c.partner && d < 3.55);
    a.model.geometry = fine ? a.body.high : a.body.low;
    const wantHair = fine && (isFighter(a) || a === c || d < 1.29);
    a.hair.visible = wantHair && (a === c || hairBudget-- > 0);
    let h =
      atShoji(a) ? a.p.y / a.size : a.flight?.ready && !a.flight.step
        ? (a.p.y - (a.mode === 'land' ? a.flight.to.y : a.flight.from.y)) / a.size
        : 0;
    a.shadow.position.y = 0.004 - h;
    a.shadow.scale.set(1, a.place?.route ? 0.48 : 1, 1);
    const bridge = a.flight?.bridge && a.flight.ready;
    a.shadow.visible = !bridge && (!a.flight || a.mode !== 'air' || a.flight.style === 'pounce');
    for (const [l, paw] of a.paws.entries()) {
      paw.visible = (!a.flight || a.mode !== 'air') && !(atShoji(a) && a.p.y > 0.01);
      if (!bridge) paw.position.y = 0.004 - h + (a.ground?.[l].floor ?? 0);
    }
  }
  markers.visible = overview && !uiHidden && !fight;
  markers.position.copy(p);
  markers.scale.setScalar(c.size);
  let anchor = c.head
    .clone()
    .multiplyScalar(c.size)
    .applyQuaternion(c.root.quaternion)
    .add(p)
    .add(V(0, 0.145, 0))
    .project(camera);
  for (let el of [$('heart'), $('pin')]) {
    el.style.left = (anchor.x + 1) * 50 + '%';
    el.style.top = (1 - anchor.y) * 50 + '%';
  }
  $('pin').hidden = !overview || abs(anchor.x) > 1 || abs(anchor.y) > 1;
}
function resize() {
  if (layoutEditor.open) return sizePlan();
  renderer.setPixelRatio(min(1.55, devicePixelRatio, 2000 / innerWidth));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.near = 0.058;
  camera.far = 68;
  camera.updateProjectionMatrix();
  if (household.open || !catPicker.hidden) framePet();
  still = 0;
}
addEventListener('resize', resize);
resize();
$('pause').onclick = () => pause(!paused);
$('sound').onclick = () => {
  setSound(!soundOn);
  if (soundOn && selected && !paused && !review) {
    const c = fight?.pair.find(o => o.lead) ?? fight?.pair[0] ?? selected;
    speak(c, c.sparPlan || c.skirmish ? 'growl' : 'meow', true);
  }
};
const actionButtons = document.querySelectorAll('nav [data-mode]');
for (let b of actionButtons) b.onclick = () => doAction(b.id);
function watchShelf(c, spot) {
  if (c !== selected) return;
  focusMode(true);
  camAngle = yaw(spot.top, spot.base) - 0.84;
  elev = 0.28;
}
function closeExtras() {
  for (const menu of document.querySelectorAll('#extras details[open]')) menu.open = false;
}
// Keep native keyboard clicks, but suppress the pointer click following a hold.
function bindPress(button, tap, hold, interval = 0) {
  let timer, held = false;
  const stop = () => clearTimeout(timer);
  function fire() {
    if (button.disabled || !button.getClientRects().length || document.hidden || document.querySelector('dialog[open]')) return;
    held = true;
    hold();
    if (interval && !button.disabled) timer = setTimeout(fire, interval);
  }
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    stop();
    held = false;
    timer = setTimeout(fire, 500);
  };
  button.onpointerup = button.onpointercancel = button.onpointerleave = button.onlostpointercapture = stop;
  addEventListener('blur', stop);
  button.oncontextmenu = (e) => e.preventDefault();
  button.onclick = (e) => {
    if (!held || !e.detail) tap();
  };
}

// Store the two rows independently. H temporarily hides both without changing either preference.
let uiHidden = false;
function updateTopButton() {
  const expanded = !uiHidden && !document.body.classList.contains('compact-top');
  const label = uiHidden ? '操作を表示' : expanded ? '上の操作をたたむ' : '上の操作を開く';
  const button = $('toggleUI');
  button.setAttribute('aria-expanded', String(expanded));
  button.setAttribute('aria-label', tr(label));
  button.title = tr(label) + tr(uiHidden ? '（H）' : '（長押しで全操作を隠す）');
}
function setToolbar(row, expanded) {
  document.body.classList.toggle('compact-' + row, !expanded);
  if (row === 'top') {
    updateTopButton();
  } else {
    $('more').setAttribute('aria-expanded', String(expanded));
    $('more').querySelector('span').textContent = tr(expanded ? 'たたむ' : 'もっと');
    $('more').title = tr(expanded ? '遊びとしぐさをたたむ' : '遊びとしぐさをもっと表示');
  }
}
let toolbarTransition;
function toggleToolbar(row) {
  if (row === 'bottom') closeExtras();
  function change() {
    const expanded = document.body.classList.contains('compact-' + row);
    setToolbar(row, expanded);
    still = 0;
    try {
      localStorage.setItem('nekomu.controls.' + row, expanded ? 'expanded' : 'compact');
    } catch {
      // Keep the selection for this session.
    }
  }
  if (toolbarTransition) {
    // A burst of taps can arrive before the first snapshot. Skipping still
    // runs the pending toggle, so each tap counts without stacking captures.
    toolbarTransition.skipTransition();
    change();
  } else if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.body.dataset.changing = row;
    const transition = document.startViewTransition(change);
    toolbarTransition = transition;
    transition.ready.catch((error) => {
      if (error.name !== 'AbortError') throw error;
    });
    transition.finished.then(() => {
      delete document.body.dataset.changing;
      toolbarTransition = null;
    });
  } else change();
}
try {
  const previous = localStorage.getItem('nekomu.controls');
  for (const row of ['top', 'bottom']) {
    setToolbar(row, (localStorage.getItem('nekomu.controls.' + row) ?? previous) === 'expanded');
  }
} catch {
  // Both rows start compact when file storage is unavailable.
}
function toggleUI() {
  closeExtras();
  uiHidden = !uiHidden;
  document.body.classList.toggle('ui-hidden', uiHidden);
  updateTopButton();
  if (uiHidden) {
    $('toast').hidden = true;
    mark.visible = false;
  }
  if (review) (uiHidden ? $('toggleUI') : $('hideReview')).focus({ preventScroll: true });
  if (fight) (uiHidden ? $('toggleUI') : $('hideFighter')).focus({ preventScroll: true });
  still = 0;
}
bindPress($('toggleUI'), () => uiHidden ? toggleUI() : toggleToolbar('top'), toggleUI);
$('more').onclick = () => toggleToolbar('bottom');
$('hideReview').onclick = toggleUI;
$('leaveFighter').onclick = endFighter;
$('hideFighter').onclick = toggleUI;
const plushButtons = document.querySelectorAll('[data-plush]');
function showToySpace() {
  const select = $('toyAmount'), space = toySpace();
  if (select.dataset.space === String(space)) return;
  select.dataset.space = space;
  const quantity = Math.min(space,Number(select.value) || 1);
  select.replaceChildren(...Array.from({length:space},(_,i)=>new Option('× '+(i+1),i+1)));
  if (!space) select.add(new Option('× 0',0));
  select.value = quantity;
  select.disabled = !space;
  $('toyCount').textContent = (toyLimit-space)+' / '+toyLimit;
  for (const b of plushButtons) b.disabled = !space;
}
$('toyAmount').closest('details').addEventListener('toggle',showToySpace);
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#extras, #toggleUI')) closeExtras();
});
$('extras').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  // The window panel stays open while the time and weather are adjusted.
  if (!button || (button.closest('#outside') && button.id !== 'watchWindow')) return;
  if (button.dataset.activity) {
    roomActivity = button.dataset.activity;
    for (const option of $('activity').querySelectorAll('button'))
      option.setAttribute('aria-pressed', String(option === button));
    return;
  }
  closeExtras();
  if (button.id === 'fighter') beginFighter();
  else if (button.id === 'tidy') {
    resetProps();
    for (const c of cats) if (c.reserved?.shelf) c.onPerch = null;
    still = 0;
    notify('棚の小物を元に戻しました');
  } else if (button.dataset.tunnel) doAction('tunnel', { kind: button.dataset.tunnel });
  else if (button.dataset.shoji) doAction('shoji', { action: button.dataset.shoji });
  else if (button.dataset.claw) doAction('claw', button.dataset.claw);
  else if (button.dataset.plush) doAction('newPlush', button.dataset.plush);
  else if (button.id === 'findFavorite') doAction('plush', selected.favoritePlush?.kind);
  else if (button.dataset.prop)
    doAction(
      'knock',
      shelfProps.find((p) => p.id === button.dataset.prop),
    );
  else doAction(button.id);
});
const settingsDialog = $('settingsDialog');
$('settings').onclick = () => {
  keys.clear();
  closeExtras();
  settingsDialog.showModal();
};
$('dismissSettings').onclick = () => settingsDialog.close();
settingsDialog.onclick = (e) => {
  if (e.target === settingsDialog) settingsDialog.close();
};
const guide = $('guide');
const guideTabs = [...guide.querySelectorAll('[role="tab"]')];
function showGuideTab(tab) {
  for (const item of guideTabs) {
    const active = item === tab;
    item.tabIndex = active ? 0 : -1;
    item.setAttribute('aria-selected', String(active));
    $(item.getAttribute('aria-controls')).hidden = !active;
  }
}
for (const [i, tab] of guideTabs.entries()) {
  tab.onclick = () => showGuideTab(tab);
  tab.onkeydown = (e) => {
    const n = guideTabs.length;
    const next = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    showGuideTab(guideTabs[next]);
    guideTabs[next].focus();
  };
}
$('help').onclick = () => {
  keys.clear();
  closeExtras();
  showGuideTab(guideTabs[0]);
  guide.showModal();
  $('basicGuide').scrollTop = 0;
};
$('dismissGuide').onclick = $('close').onclick = () => guide.close();
guide.onclick = (e) => {
  if (e.target === guide) guide.close();
};
$('home').onclick = () => focusMode(!overview);
$('all').onclick = () => focusMode(false);
$('one').onclick = () => focusMode(true);
for (const [id, step] of [['minus', -1], ['plus', 1]]) {
  bindPress($(id), () => count(requested + step), () => {
    count(requested + step, false);
    scheduleHouseholdSave();
  }, 90);
}
function cycleCat(step) {
  const present = cats.filter(isResident);
  select(present[(present.indexOf(selected) + step + present.length) % present.length]);
}
$('next').onclick = () => cycleCat(1);
$('prev').onclick = () => cycleCat(-1);
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('full').hidden = true;
  }
};
if (!document.fullscreenEnabled) $('full').hidden = true;
addEventListener('keydown', (e) => {
  if (layoutEditor.open || guide.open || household.open || settingsDialog.open || $('souvenirs')?.open || $('homePanel')?.open) return;
  if (!catPicker.hidden && (e.code === 'Escape' || e.code === 'KeyH')) {
    togglePicker(false);
    if (e.code === 'Escape') return;
  }
  if ((e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) ||
      (e.code === 'Escape' && uiHidden)) {
    e.preventDefault();
    if (!e.repeat) toggleUI();
    return;
  }
  if (e.code === 'Escape') closeExtras();
  if (fight) {
    if (e.code === 'Escape') endFighter();
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) pause(!paused);
    }
    return;
  }
  if (review) {
    if (e.code === 'Escape') endReview();
    else if (e.target.tagName === 'SELECT') return;
    else if (e.code === 'Space' && !e.repeat && e.target.type !== 'checkbox' &&
        e.target !== $('toggleUI') && e.target !== $('hideReview')) {
      e.preventDefault();
      $('demoPlay').click();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      seekReview(Math.floor(review.at) + (e.code === 'ArrowLeft' ? -1 : 1));
    }
    return;
  }
  if (e.target.type === 'range' && e.code.startsWith('Arrow')) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    if (!e.repeat) pause(!paused);
  }
  if (e.code === 'KeyV' && !e.repeat) focusMode(overview);
  if (e.code === 'KeyJ' && !e.repeat) doAction('jump');
  if (e.code === 'KeyB' && !e.repeat) doAction('bed');
  if (e.code === 'KeyG' && !e.repeat) doAction('wash');
  if (e.code === 'KeyK' && !e.repeat) doAction('scratch');
  if (e.code === 'KeyL' && !e.repeat) setDarkMode(!outside.darkMode);
  if (/^(Arrow|Key[WASD]|Shift)/.test(e.code)) {
    e.preventDefault();
    if (paused) pause(false);
    keys.add(e.code);
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  releaseFeather();
  releaseHand();
  drag = null;
  touches.clear();
});
function changeZoom(v) {
  if (review) {
    review.zoom = cl(v, 0.53, 1.7);
    return;
  }
  if (overview) wideZoom = cl(v, 0.39, 1.37);
  else zoom = cl(v, 0.66, 3.35);
  still = 0;
}
canvas.onwheel = (e) => {
  e.preventDefault();
  if (fight) return;
  changeZoom((review ? review.zoom : overview ? wideZoom : zoom) * Math.exp(e.deltaY * 0.001));
};
canvas.onpointerdown = (e) => {
  if (fight) return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, e);
  drag = {
    x: e.clientX,
    y: e.clientY,
    angle: review ? review.angle : overview ? wideAngle : camAngle,
    elev: review ? review.elevation : overview ? wideElev : elev,
    moved: false,
  };
  if (touches.size === 2) {
    releaseFeather();
    releaseHand();
    let [a, b] = touches.values();
    pinch =
      hypot(a.clientX - b.clientX, a.clientY - b.clientY) *
      (review ? review.zoom : overview ? wideZoom : zoom);
    drag.moved = true;
  }
};
canvas.onpointermove = (e) => {
  if (!touches.has(e.pointerId) || !drag) return;
  still = 0;
  touches.set(e.pointerId, e);
  if (touches.size === 2) {
    let [a, b] = touches.values();
    changeZoom(pinch / hypot(a.clientX - b.clientX, a.clientY - b.clientY));
    return;
  }
  let dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (hypot(dx, dy) > 4) drag.moved = true;
  if (drag.moved) {
    if (review) {
      review.angle = drag.angle - dx * 0.007;
      review.elevation = cl(drag.elev + dy * 0.006, review.jump ? 0.016 : 0.15, PI * 0.5);
    } else if (selected.mode === 'flick' && !overview) {
      moveFeather(e);
    } else if (selected.petHand && !overview) {
      moveHand(e);
    } else if (overview) {
      wideAngle = drag.angle - dx * 0.006;
      wideElev = cl(drag.elev + dy * 0.004, 0.44, 1.45);
    } else {
      camAngle = drag.angle - dx * 0.007;
      elev = cl(drag.elev + dy * 0.005, 0.03, 1.409);
    }
  }
};
canvas.onpointercancel = (e) => {
  releaseFeather();
  releaseHand();
  touches.delete(e.pointerId);
  drag = null;
};
canvas.onpointerup = (e) => {
  releaseFeather();
  releaseHand();
  touches.delete(e.pointerId);
  let click = drag && !drag.moved;
  drag = null;
  if (!click) return;
  if (review) {
    $('demoPlay').click();
    return;
  }
  const ray = new T.Raycaster();
  ray.setFromCamera(
    new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
    camera,
  );
  // Once the furniture moves, the bookcase or a carton may be in front
  // of a step or sofa seat. Resolve the nearest surface in a single pass.
  const surfaces = [sofaGroup, tower, wallShelves, bookcaseGroup, bed, workArea.g, playTunnel.g, ...dens.map((d) => d.g)];
  const furniture = ray.intersectObjects(surfaces.filter((o) => o.visible), true)
    .find(({ object }) => {
      if (!object.castShadow) return false;
      // Raycaster also hits meshes beneath a hidden furniture variant.
      for (let node = object; node; node = node.parent) if (!node.visible) return false;
      return true;
    });
  let hit = null,
    best = 1e6;
  for (let c of cats) {
    if (!isResident(c)) continue;
    let d = 1;
    // The usual generous tap radius would swallow the pad just above a cat's head.
    const radius = (furniture ? 0.095 : overview ? 0.172 : 0.117) * c.size;
    for (let pt of [c.head, V(0, 0.172, 0.084), V(0, 0.147, -0.095), V(0, 0.066, 0.033)]) {
      const center = pt.clone().multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
      if (furniture && center.distanceTo(ray.ray.origin) > furniture.distance + radius) continue;
      d = min(d, ray.ray.distanceToPoint(center));
    }
    if (d < radius && d < best) {
      hit = c;
      best = d;
    }
  }
  if (hit) {
    if (hit === selected) {
      if (overview) focusMode(true);
      else doAction('pet');
    } else select(hit);
    return;
  }
  if (visitor.visible && ray.intersectObject(visitor, true).length) return doAction('punch');
  if (milk.visible && ray.intersectObject(milk, true).length) return doAction('milk');
  if (waterPuddle.active && ray.intersectObject(waterPuddle.group, true).length) return doAction('drinkPuddle');
  if (furniture) {
    let part = furniture.object;
    while (part.parent !== room && !landingPads.has(part)) {
      const prop = part.userData.prop;
      if (prop?.state === 'ready') return doAction('knock', prop);
      part = part.parent;
    }
    const pad = landingPads.get(part);
    if (part === playTunnel.g) return doAction('tunnel',
      { kind: tunnelTap(ray.ray, furniture.point), entry: furniture.point });
    if (pad) return doAction(pad.route === platforms ? 'tower' : 'wallSteps', pad);
    if (part === sofaGroup) return doAction('sofa', sofaGroup.worldToLocal(furniture.point).x < 0 ? spots[0] : spots[1]);
    if (part === bookcaseGroup) return doAction('shelf');
    if (part === bed) return doAction('bed');
    if (part === workArea.g) return doAction('mat');
    const d = dens.find((box) => box.g === part);
    if (d) {
      if (d.owner && isResident(d.owner)) select(d.owner);
      else doAction('box', d);
      return;
    }
    return doAction(part === tower ? 'tower' : 'wallSteps');
  }
  if (roomFinish === 'tatami' && tapShoji(ray)) return;
  if (ray.ray.distanceToPoint(ball.position) < 0.069) return doAction(mouseMode ? 'mouse' : 'ball');
  let h = ray.intersectObject(floor)[0];
  if (h) doAction('walk', h.point);
};
// Tapetum lucidum eyeshine: catches light when the room is dark, the cat's
// eyes are open, and its gaze aligns closely with the viewer's camera.
const _eyeHeadPos = V(),
  _eyeFwd = V(),
  _eyeToCam = V();
function updateEyeGlow() {
  const dark = review ? 0 : outside.darkLevel * (1 - sm(0.18, 0.85, outside.flash));
  for (const c of cats) {
    if (!c.eyeUniforms) continue;
    if (dark < 0.005 || !c.root.visible) {
      c.eyeUniforms.eyeGlow.value = 0;
      continue;
    }
    const open = sm(0.14, 0.72, c.eyeOpen ?? 1);
    if (open < 0.005) {
      c.eyeUniforms.eyeGlow.value = 0;
      continue;
    }
    _eyeHeadPos.copy(c.head).multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
    const e = c.m[39].elements;
    _eyeFwd.set(e[8], e[9], e[10]).normalize().applyQuaternion(c.root.quaternion);
    _eyeToCam.subVectors(camera.position, _eyeHeadPos).normalize();
    const align = _eyeFwd.dot(_eyeToCam);
    const direct = sm(0.32, 0.85, align);
    const pupilFactor = sm(0.35, 1.25, c.pupilWidth ?? 1);
    c.eyeUniforms.eyeGlow.value = dark * open * direct * (0.45 + 0.55 * pupilFactor) * 1.75;
  }
}
let last = 0;
function loop(ms) {
  let dt = min(0.091, max(0.0001, (ms - last) / 1000));
  last = ms;
  if (layoutEditor.open || planPreview) {
    requestAnimationFrame(loop);
    return;
  }
  if (review) {
    skyTick(0, true);
    updateEyeGlow();
    showReview(dt);
    requestAnimationFrame(loop);
    return;
  }
  const running = !paused && !guide.open && !household.open && !settingsDialog.open && !$('souvenirs')?.open && !$('homePanel')?.open;
  skyTick(running ? dt : 0);
  if (running || surprises.finish !== roomFinish) syncSeason();
  if (running) {
    still = 0;
    for (let n = max(1, Math.ceil(dt / 0.017)), i = 0; i < n; i++) update(dt / n);
    for (let c of cats) pose(c, dt);
    poseDrinking();
    posePlush();
  }
  if (still < 1.62) {
    view(dt);
    updateEyeGlow();
    status();
    renderer.render(scene, camera);
    still += dt;
  }
  requestAnimationFrame(loop);
}
loadLayout();
syncSeason();
seed = 352848;
planRoom();
for (const id of plannedCats) addCat(false,id);
count(requested, false);
focusMode(false);
view(0.1);
status();
renderer.render(scene, camera);
seed = Math.floor(Math.random() * 4294967296);
$('loading').remove();
if (location.protocol === 'file:') {
  for (const link of document.querySelectorAll('.notesLink')) {
    link.href = 'https://nekomu.pet/notes/';
  }
}
const replayKind = new URLSearchParams(location.search).get('replay');
if (
  replayKind &&
  Array.from(document.querySelectorAll('[data-pass]')).some((b) => b.dataset.pass === replayKind)
) {
  beginReview(replayKind);
}
requestAnimationFrame((ms) => {
  last = ms;
  loop(ms);
});
