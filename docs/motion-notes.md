# How the cats of nekomu move

First published December 16, 2026 · [How to play and controls](../README.md)

**When a movement looks odd, start by asking what moves first and what stays on the ground.** In a walk, watch the paw that carries the weight until the last moment. As two cats pass, look for the hips trailing the shoulders. In a jump, watch the hind paws keep pushing long after the front paws lift.

These notes bring together what we learned from footage and research papers while animating the cats of nekomu, and the questions that will guide the next round of changes. An **observation** is something we could see in the footage or establish from a source. A **hypothesis** is an interpretation we still want to test. **In the simulator** describes choices we made about movement and timing. Even a motion you can already watch may rest on a hypothesis we have yet to check against real cats.

Komugi, Suzu and Kuro are some of the cats we used for these comparisons. In Replay you can also choose cats you have met in the room or adopted into your family.

## What to watch for

Here are some places to look in the room and in slow motion. To find **Replay**, expand the controls with ‹ at the top right of the room, then open **How to play** with the question mark. Replay is at the bottom.

| Motion | Where to look | Question to explore |
| --- | --- | --- |
| Jumping up and down | Replay → Jump → Jump up or Jump off | How does platform height affect when the front paws begin to reach? |
| Wall steps and cat tree | Choose under Climb and watch from the side in Follow | Which hind paw stays on the step below? What makes the cat at the top lift its head? |
| Slow walk and base of the neck | First half of Replay → Actions → Walk & run at 0.25× | Where does each hind paw land? What happens to the neckline as the shoulder advances? |
| Passing | Replay → Passing | How long after the shoulders do the hips shift sideways? |
| Turning | Turn or Corner under Actions, with Prints on | Which paw stays down as the front paws turn? Does a paw lift again just after landing? |
| Hind joints | Actions → Walk & run with Hind legs on | How do the joints yield on contact, extend at push-off and fold for the swing? |
| Licking and scratching | Choose under Actions, or press `G` or `K` in the room | Can you see the tongue touch the wrist and the hind toes touch the shoulder? |
| Breathing while seated | Rest → Breathing | Which expands first, chest or flank? Where is the front paw as one shoulder dips? |
| Looking around at rest | Rest → Loaf, Side sit or Listen | Which front paw stays down? How long before the face follows a shift of gaze? |
| Crossing a low rim | Press `B` for the red bed | Can the other paws support the cat until the hind paws clear the rim? |
| Swatting | Swat and Spar | Can you distinguish a tentative touch, repeated downward taps and a sideways sweep? Does the cat favor one paw? |
| Sleeping together and wrestling | Choose under Replay → Pair and look down at an angle | Whose back moves in sleep? Once paws reach shoulders in a grapple, who twists first? |
| Plush toys | Choose under Toys, then Sleep while the cat carries it | Watch the mouth during carrying, the braced paws in a tug and the shift of support from lower paw to upper wrist in a cuddle. |
| Listening, rolling and tail movements | Choose under Relax and lower the camera to face level | Which moves first, ears or face? How do the wrists fold? How long does the tail tip pause? |
| Sleeping positions | Choose Sleep on the open floor or cat tree and follow a cat of your choice | Watch the cheek and lower wrist touch down, the ears and paws move in sleep and the roll travel from chest to hips. |
| Petting | Follow → Pet, then drag the hand in front of the chest | How do the eyes open as the fingers leave? Which paw stays down when the other reaches? |
| Storms and darkness | Sky → Storm or Lights out | Compare reactions to lightning and thunder. Watch the pause between flattening the ears and running, and the quiet steps in the dark. |
| Looking out | Sky → Watch the window in sun, rain and at night | Which way do the face and ears turn when a bird hops? Where are the chin and paw pads as a drop slides down? |

## J01 Why did all four paws seem to spring up together?

**What looked odd.** In the first version all four legs straightened like springs before the front paws reached for the landing. The whole cat bounced like a figurine.

**Observation.** In slow motion from the side, the wrists are still softly bent as the front paws rise in front of the chest. The hind legs stretch back to push off. Only then, in midair, do the front legs reach forward. There is a distinct interval between lifting the front paws and reaching full extension for landing.

| Footage and approximate times | What to watch |
| --- | --- |
| [MixiMix22, *Katzensprung in Zeitlupe*](https://commons.wikimedia.org/wiki/File:Katzensprung_in_Zeitlupe.webm), 9.0–11.5 s | A cat jumps across a pond. Follow the rise of the chest through to the reach in midair. Grass hides the precise instant the toes leave the ground. |
| [Record 124, *Salto – Cat Jump*](https://commons.wikimedia.org/wiki/File:Salto_-_Cat_Jump.webm), 2.6–5.6 s | A cat jumps between walls. One frame shows the front paws tucked under the chin and the hind legs stretched far back. |

**Hypothesis.** We expect to see the wrists fold and the paws rise to the chest on a jump to a high platform too. Both jumps here are nearly horizontal. We still want to know how height affects the angle of the chest and the start of the reach.

**In the simulator.** The chest rises while the hips stay low. The hind legs push off, then the elbows and wrists extend in flight. The front paws take the weight on landing and the hind paws catch up a little later. Dropping from a high shelf and clearing the low rim of a bed now follow separate paths.

**Try it.** Open Replay → Jump up at 0.25× or step through with the arrow keys. Green dots mark the front paws and red dots the hind paws. The times below are on the replay clock.

| Approximate time | What happens |
| --- | --- |
| 0.33 s | Green dots lift while red dots stay on the floor. |
| 0.45 s | The hips rise. The hind toes push to the very last moment. |
| 0.60 s | The elbows open and the front paws reach past the nose. |
| 0.90–1.00 s | Green dots stop on the platform. Red dots land a beat later. |

**How height changes the leap.** For a long time every climb above half a metre used the same pose, and every descent did too. A cat stepping off a cushion dived as if from a wardrobe. These differences are our reading of how a cat might spread the effort. We have not yet measured them against footage.

| Height | Going up | Going down |
| --- | --- | --- |
| A low step | A short crouch and a nearly level back | The front paws step down while the back stays almost flat |
| About half a metre | The chest rises about 45 degrees | The shoulders lead and the hips follow |
| Almost straight up or down, at any height | The body rises upright and tips over the edge at the top | The cat goes head first, with the front paws reaching down below the chest |
| Well over a metre | A longer crouch with eyes on the edge, then the body stretches almost upright and tips forward near the top | A longer look down, a dive that levels out in midair, then a deeper crouch and a slower rise on landing |

**Next comparison.** We would like a side view showing both the takeoff surface and the platform edge. Aligning the frames where the hind paws leave will let us compare front paw height relative to the nose, chest and edge.

## W01 Footwork and the back of the neck at a slow walk

**Hypothesis.** Even a slight slide under a planted paw takes the weight out of a step. At a slow walk we also noticed two problems worth separating. The neck looked thick at the base, and its outline kinked each time the shoulder came forward.

**Two ways to walk.** In [@dycwjb5992363’s animation on X](https://x.com/dycwjb5992363/status/2134955556314226804), watch the slow walk from the side. The forepaw lands soon after the hind paw on the same side, and the eyes sit above the line of the back. Our cats used to carry their heads well forward with their eyes below that line. In [footage and measurements of walking cats](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0003808), the spacing between footfalls varies with posture. A [study of where cats look as they walk](https://pmc.ncbi.nlm.nih.gov/articles/PMC4169884/) also describes how cats lower their heads and necks when they need to place their paws precisely.

**In the simulator.** A planted paw keeps its place on the floor. At the start of the swing we choose its next landing. When the stride allows, the hind paw lands near the print of the front paw on the same side. Some cats follow that print more closely than others. The front wrist folds slightly in flight and the hind leg swings forward heel (hock) first.

Each cat has a familiar stride length, rhythm and way of carrying its head. In the room, a sleepy cat takes shorter steps and barely lifts its toes. A cat following a scent lowers its neck, while one that hears a sound can lift its head without pointing its nose at the ceiling. Watch the base of the tail too. When the tail rises, the neck often rises a little with it.

**Try it.** Watch the first half of Replay → Actions → Walk & run from the side at 0.25×. Switch cats and compare the delay between the two paws on the near side. Then follow the line of the back towards the ears. Does the outline of the neck change as the shoulder advances? The early walking study compares two earlier versions at 39 cm/s.

### What happens to the back as a front paw pushes down?

Watch Walk & run from above and a little behind. As the body passes over a planted front paw, the shoulder on that side rises. Pause at its highest point and go back a few frames. The toes are already down.

In the room, the shoulder blade slides along the rib cage as the front leg takes the weight. At a walk, the sideways sway travels from the pelvis through the lower back to the chest. Once the cat runs, try following the height of the hips from the side. The push of the hind legs lifts the pelvis first and the chest follows. We chose the size and timing of the sway by watching the feet.

### The tail at the first step

Follow the stripes in [Magda Ehlers’s pavement footage](https://www.pexels.com/video/cat-walking-on-pavement-13692899/). At 5.52 seconds the cat trails its tail low. At 6.00 the base points up, the middle still droops and the striped tip is almost level. By 6.52 the middle has risen too. We used this changing outline in the walk, adding a small swing with each stride. We adjusted the sideways swing in the model as seen from behind at an angle.

Two side views from Bishop and colleagues show cats walking at the same speed. Between 4.5 and 7.5 seconds one trails its tail low while the other holds it high for several steps. Compare [S1](https://commons.wikimedia.org/wiki/File:Whole-Body-Mechanics-of-Stealthy-Walking-in-Cats-pone.0003808.s001.ogv) and [S2](https://commons.wikimedia.org/wiki/File:Whole-Body-Mechanics-of-Stealthy-Walking-in-Cats-pone.0003808.s002.ogv). In the first half of Walk & run, try following the sway of the hips with each step separately from the tail height held over several steps.

## P01 Passing without turning the whole body

**Hypothesis.** When cats squeeze past each other, the forequarters seem to slip sideways first and the hips follow a beat later. A sharp detour with the whole body looked excessive. Different cats may choose different paths, and we still need more footage.

**In the simulator.** We separated the intended direction of travel from the brief sidestep. Head, shoulders and hips move aside in turn and the next paw lands farther to the side. When paths cross, the slightly later arrival passes behind the other cat.

A corner of furniture briefly hiding the destination, or another cat suddenly dodging the other way, used to make the neck twitch from side to side. Now the nose follows the eyes with a slight delay. If two cats approach from opposite sides at much the same speed, the watcher keeps following the first one.

A gap between sleepers can admit a nose but stop a pair of shoulders. The walker used to bounce from one cat to the other, stepping in place. Now the stride shortens before the gap and the raised paw comes down. Tap the floor beyond the pair and you may see the walker pause and go around the open side.

Sometimes the cat crouches and hops over a sleeper. If another cat moves into the landing space before takeoff, the hips rise and the jumper thinks better of it. Or the walker may tap the sleeper once, sometimes twice, with a front paw. The walker waits while the sleeper uncurls and steps aside, then walks on.

**Try it.** Compare Head-on, Crossing and Stop under Replay → Passing. Green traces the shoulders and red the hips. Around the closest approach, do the two lines move together like a rigid bar? Does the cat turn back too abruptly just after passing?

Leap over shows the front and hind paw paths from the side. In Wake & pass the walker taps the sleeper’s back once with each front paw. Watch the pause between withdrawing the second paw and the sleeper getting up to make way.

## W02 Over a low rim, front paws first

**Observation.** [McVea and Pearson (2006)](https://pmc.ncbi.nlm.nih.gov/articles/PMC6674580/) had cats step over obstacles 3–7.2 cm high and pause after the front paws had cleared them. Even when the researchers lowered the obstacle during the pause, the hind paws rose to clear the original height. This suggests a way to carry a memory of the step from front to back. Training the cats to step over it leaves open the question of when a freely moving cat would choose to jump.

In [a study of small objects on a walkway](https://pmc.ncbi.nlm.nih.gov/articles/PMC5539443/), cats with room to spare preferred going around a single small obstacle. It makes sense to treat a long bed rim differently from a small object a cat can skirt.

**In the simulator.** The red bed has a low rim. The [walking code](../src/travel.js) calculates toe lift from the shape of the rim and where each paw crosses it. The chest rises a little for the front paws and the hips follow for the hind paws. We also removed a curious standing long jump that cats made when all the high places were full. Playful pounces and the long jump in Replay remain.

**Boxes and litter trays.** [Lavoie and colleagues (1995)](https://pubmed.ncbi.nlm.nih.gov/8542976/) found especially large changes at the elbow of the leading foreleg and the shoulder of the trailing one. Knee flexion changed in both hind legs.

We borrowed that distinction for the box and litter tray, both low at the front. The cat looks down, folds one front leg and lifts it. Once that paw lands beyond the rim, the other swings forward from the shoulder. After the chest has passed, the hind paws clear the same spot. Inside, the face leads the turn and the paws make small adjustments. We chose stride length and turning speed to suit the size of the box in this room.

**Try it.** Watch Box or Litter box from the side under Replay → Daily. Follow the front paw left on the near side. Even as the body moves forward, the toes stay down until the opposite paw lands. In the room, press `B` to visit the red bed. After a short rest, press `B` again to compare the way out.

## P02 A favorite paw and the first touch of an unfamiliar object

Several accounts of feline behavior describe how cats reach for toys and unfamiliar things.

| What we read | In the simulator |
| --- | --- |
| [*Companion Animal Behaviour Problems*, chapter 9, around figure 9.3](https://elibrary.mjfveterinarycollege.org/public/images/post/1667366395.Companion%20Animal%20Behaviour%20Problems.pdf#page=121) distinguishes a downward *poke* from a sideways *bat* in kittens at play. | Each has its own windup, follow-through and direction of toy wobble. Extending the distinction to sparring cats was our own idea. |
| In 42 cats, [Wells and Millsopp (2009)](https://pure.qub.ac.uk/en/publications/lateralized-behaviour-in-the-domestic-catem-felis-silvestris-catu/) found a strong paw preference when retrieving food from a container. Cats tended to use both paws when reaching for a moving target. | A cat keeps using the same paw through a flurry. After a breather it chooses again according to its preference and the target’s position. |
| Kittens in [West (1977)](https://pubmed.ncbi.nlm.nih.gov/844654/) spent longer exploring unfamiliar objects. [An article for cat owners](https://nekochan.jp/column/article/39812) describes a light first touch followed by a pause to watch an insect or new toy. | The paw reaches slowly, stops gently at the surface and draws back a little while the cat watches. We have yet to find a measurement of the force of that first touch, so we chose the speed and pause from observation. |

**Paw preference.** All 100 profiles specify sex and paw preference. You can tell sex from the symbol beside the name or from behind. It has no effect on preference or behavior. For a toy straight ahead, a right- or left-pawed cat uses its favored paw about 80% of the time. An ambidextrous cat has even odds. For an object off to one side, the nearer paw reaches. A cat sparring on its side uses the upper paw for comfort. We chose 80% so that after a while you might catch yourself thinking, “This one does use the right paw a lot.”

**Try it.** Choose Swat and watch from the side or diagonally in front. Repeat with different cats and look for a preference in the opening move. A light touch barely rocks the toy. The same paw taps down several times, pauses, then sweeps in from the side.

When the toy catches the cat’s eye again, the cat walks back to where you put it. Even if the toy faces away, its base stays put. From the side you can see the steps shorten and the paw reach for the wobbling tip.

### Before the first swat in Spar

In [a photograph of two cats facing off](https://commons.wikimedia.org/wiki/File:Kucing_yang_bersiap_untuk_berkelahi.jpg), both have lowered their heads to shoulder height. Their noses almost touch. In [a broadside display](https://commons.wikimedia.org/wiki/File:Arched_Cyprus_and_Tabby.jpg) the whole back forms a high arch. The [University of Edinburgh’s guide to feline posture](https://vet.ed.ac.uk/sites/default/files/2024-09/Feline%20body%20language.pdf) also distinguishes standing with the hind legs slightly extended from arching the back with the fur on end.

Spar in the room joins these poses into one motion. The cat braces its hind legs, swings its hips out and arches high while keeping its face toward the other cat. In profile, trace the broad hill of the back down to the shoulders. There is a shallow dip just behind the ears before the line rises around the head.

Drawing on the [ASPCA’s account](https://www.aspca.org/pet-care/cat-care/common-cat-behavior-issues/aggression-cats), we raised the fur from back to tail. The ears spread outward with the tips angled up, a little differently for each cat. After an open-mouthed stare, the shoulders square up just before a paw comes out. The ears flatten as the face pulls back.

From the front, the line from the inner corner of the eye to the bottom of the pupil runs almost level, then rises toward the outer corner. The corners of the mouth and tip of the chin form an inverted triangle. Canines peek from behind the upper lip. The tongue extends along the lower jaw with the edges curled slightly.

[An ethogram of the domestic cat](https://www.mdpi.com/2813-9372/1/3/21) describes a shift of weight backward as one or both front paws rise. Here the hips sink a little as one paw lifts, leaving three legs to support the body.

Cats meeting side on shorten their steps and turn to face each other. We let the taller cat duck a little and the smaller one stretch up to keep their paws within reach.

**There’s already a paw beside that cheek.** Replay → Pair → Swat starts at normal speed. Before you can follow one swing, the other paw is out. Three swats, a breath, then four more. After a pause both switch paws.

Look just before the first blow. One cat pushes its hips out and arches. A moment later the other draws back, tail close to the floor. In the room, the cat that gave the first warning may take the first hit. After the pause, does it sweep again with its favorite paw or return the blow with the other?

**Wrists and pads.** In [X-rays of cats reaching for food (Boczek-Funcke and colleagues, 2000)](https://pubmed.ncbi.nlm.nih.gov/10792458/), the elbow bends, extends, then bends again on the return. Rotation of the forearm and movement at the shoulder help orient the wrist. We also consulted [Basa and colleagues (2021) on how the wrist bones move during forearm rotation](https://pubmed.ncbi.nlm.nih.gov/33225430/).

We tried this in a swat. At quarter speed the first paw opens outward as the forearm turns, aiming the pads at the other cat’s cheek for a sideways sweep. On the third stroke the wrist folds above the forehead and the pads turn down. We adjusted speed and wrist bend by eye.

**A breath, then up on two legs.** In [a slow-motion sequence from Netorabo](https://nlab.itmedia.co.jp/cont/articles/3275819/), the calico stretches tall while the tabby sinks low, tucks its chin or recoils. In the last picture the calico already has its front paws on the desk. The tabby still has one raised. In [a side view from Maido News](https://maidonanews.jp/article/15726131?page=1), one paw reaches the other cat’s chin while the second is at its chest.

At first the cats rose at the same distance they kept on all fours. Both seemed stuck in a half crouch with their arms out. We let the hind paws step in one at a time to bring the chest over the hips. As the striker stretches up, the receiver sinks. The photos give us no precise speeds or distances, so we chose spacing and timing within reach of these cats’ paws.

Watch the last four strokes of Replay → Pair → Swat at quarter speed. The hind toes stay where they stepped in despite all that activity above. Which cat lowers its chest first?

**Almost dodged it.** Compare the first two strokes in Trading swats. The first paw touches the cheek before the face moves. For the second, the cat ducks early and the paw passes overhead. Later a blow lands just as the cat starts to pull back. In the room the response varies a little each time.

**Paws on shoulders.** Try Wrestle with Komugi and Kuro. Kuro leans sideways to dodge the last swat. Komugi takes the opening, sinks low and dives in. As paws reach shoulders, Komugi braces the hind legs and swings the hips. Kuro falls sideways, chest first. The hips turn a moment later, freeing the hind paws to kick alternately at Komugi’s chest.

The receiver’s shoulder draws back just after the kicking leg extends. On the last kick Komugi springs clear first and Kuro gets up. We gave them a long, still look at one another after that sudden separation. We would like to see real cats from the side and above to find out which hind paw stays down longest as a cat rolls onto its side.

With the same pair in the room, Kuro may grapple first. Current mood plays a part alongside personality. A cat with energy to spare kicks back repeatedly. A sleepy one calls it quits early.

**Mischief up high.** Under Swat, try On the sofa and Both fall. On the sofa the instigator is still on the seat when the other loses footing. On the tree both lose support and twist in different directions in midair. We staged these endings to show the momentum of the prank.

**Who started it?** A scuffle in the room begins with a little tap. The recipient may spin around and dash away, leaving the instigator standing there alone.

If they stay face to face, one may puff up while the other hangs back and watches. One keeps swatting. Another stops mid-windup, waits for the other to duck, then scoops up from below. With sound on, listen for a short hiss or a low growl that grows into a long, loud call.

**Was that a retreat?** As a gap opens, look at the face of the cat moving away. A cat preparing another attack keeps staring as it backs up, hind paws first. Sometimes it springs backward.

Watch the other front paws too. After a short delay, the watcher may take a step forward. That step can still be underway when the retreat stops. As their noses draw close, the retreating cat’s paw may fly in sideways to the other’s cheek. With a wider gap it may pounce. We set stride lengths and pauses separately so you can tell who moved first.

**Circling.** A little farther apart, the advancing cat opens a front paw out to the side. A hind paw follows and the opposite pair catches up. Use the rug as a landmark. The cat works its way around the other while keeping almost the same distance. The other shifts its feet to keep facing it. A small pause gives you time to wonder who will move first.

When one cat turns and runs to end the quarrel, the other may simply watch. Some follow a little later and land a parting pat on the rump.

Given an opening on the sofa or bookshelf, a cat may jump up just to take aim from above. As the higher cat crouches, watch the paws below. Some cats raise a paw to meet the attack. Others leap sideways with eyes still on the jumper. A successful dodge leaves the jumper landing where its partner stood. If caught, the lower cat begins to tip sideways with paws hooked over both shoulders while the jumper’s hind feet are still in the air.

**A hug and a rest?** After a short exchange on their hind legs the cats may wrap their front legs around each other’s shoulders. They seem perfectly still, yet as one pushes up the other’s hips sink little by little. Eventually one gives way and both roll to the floor, still locked together. We let them hold on a little longer lying down than standing.

**Still holding on.** One paw stays hooked over a shoulder while the other pats away. As the cats roll together, the lower cat gets a paw free. A cat pinning the other with both paws may briefly take a mouthful of scruff, just until the lower cat twists and pushes back with both hind feet together. We added these exchanges for the pleasure of guessing who will move next.

Open More → Paw Fighters to watch the same moves in a winner-stays-on tournament in the room. The camera follows both contestants, though a passing tail can still hide the decisive blow.

**Next comparison.** We would like footage of adult cats touching something new and a familiar toy. How do they slow down before contact? How long do they watch after drawing back? How many times do they use the same paw in succession?

## W03 When do the knee and hock straighten and fold?

**The problem.** Seen from the side, the thigh runs down and forward from hip to knee. The shin angles back to the heel, or hock, with a long stretch of foot between there and the toes. Our old model worked backward from the angle at the toes to place the hock and then the knee. When hock and hip came level in a sprint, the knee swung oddly outward. During a scratch even the length of the shin changed.

**Observation.** As both [a three-dimensional model of the feline hind limb](https://pmc.ncbi.nlm.nih.gov/articles/PMC2043500/) and [a study estimating knee position during walking](https://pubmed.ncbi.nlm.nih.gov/30080884/) point out, fur makes it difficult to locate the center of the knee by eye. Follow the nearer striped hind leg at 5.60–7.00 seconds in [Magda Ehlers’s side view](https://www.pexels.com/video/cat-walking-on-pavement-13692899/). The white paw lands around 5.76 and holds its ground as the hips move on. Around 6.5 the hock passes the toes and they lift. The paw swings in a low arc past the hock and lands again around 6.9.

**Comparing measurements.** For angles beneath the fur we turned to [Gregor, Smith and Prilutsky (2006)](https://pubmed.ncbi.nlm.nih.gov/16207777/) and their [level walking data, figure 3 and tables 1 and 2](https://analisedemarcha.com/papers/med_vet/Gregor_etal_JN_2006.pdf#page=4). A straight joint has an internal angle of 180°. The joints yield under load just after contact, straighten toward push-off and fold deeply again during the forward swing. We measured six consecutive cycles walking straight at 0.54 m/s. The study gives means ± standard deviations. The model columns give the range over six cycles.

| Measure | Level walking in the study | Before | After |
| --- | --- | --- | --- |
| Time on the ground per cycle | 61.6 ± 2.9% | 67–68% | 61–63% |
| Knee at contact | 132 ± 17° | 91–95° | 129–136° |
| Hock at contact | 130 ± 9° | 117–122° | 127–134° |
| Minimum knee angle in swing | 98 ± 9° | 70–72° | 95–100° |
| Minimum hock angle in swing | 102 ± 9° | 89–92° | 98–102° |

Walk & run includes the first step and acceleration, so expect some departures from these steady walking angles.

**In the simulator.** The knee used to land so deeply bent that it had little room to absorb weight. We now find joint positions from the hip-to-toe distance and the difference between knee and hock angles at each phase, keeping bone lengths fixed. The rise and fall of the hips fits the swing. In the standard model the thigh, shin and hock-to-toe segments measure 90, 96 and 74 mm respectively. Only curled-up sleep uses a special interpolation.

**Try it.** Turn on Hind legs under Replay → Actions → Walk & run. Yellow marks the knee, light blue the hock and white the hip and toes. Compare side views at 0.70 seconds (taking weight), 0.93 (push-off), 1.07 (forward swing) and 1.20 (next contact). The overlay follows the leg nearer the camera. Keep the viewpoint fixed to follow one leg.

## T01 Which hind paw stays down while the front paws turn?

**Observation.** We followed the order in which all four paws left the ground during a walking turn and a big turn from a standstill.

| Scene | Visible footwork | What we saw |
| --- | --- | --- |
| [Turning along a wall, Magda Ehlers](https://www.pexels.com/video/cat-walking-on-pavement-13692899/) | 5.92–7.64 s | The far front paw steps first, then the near white front paw lands toward the camera. The near hind paw lands and the far one draws in as the cat stops. |
| [A white cat turning to a toy, cottonbro studio](https://www.pexels.com/video/playing-bait-with-a-cat-6864989/) | 5.84–7.76 s | The face turns first, followed by the front paw on screen left. Around 6.6 s the near front paw crosses in front of it. The near hind paw stays planted until it steps forward around 7.5 s. |

With different starting poses and speeds, we cannot conclude that the inside front paw always goes first. Overlapping legs leave a few frames of uncertainty about contact, and the pictures alone cannot tell us how much weight each paw carries. What stands out in both is the anchor a hind paw provides while the front paws busily change direction.

**In the simulator.** The walking rhythm and turning motion used to ask for a new step independently. A hind paw might lift just two frames after landing and move only a few millimeters. Sometimes both hind paws were airborne at the end of a turn.

Taking a cue from [research on walking around obstacles](https://pmc.ncbi.nlm.nih.gov/articles/PMC5539443/), we now make separate decisions for front and hind paws. A swinging paw finishes its stride. A newly landed paw gets time to bear weight. The inside front paw makes a small turn and the outside one sweeps around it. Once the hips have shifted and twisted far enough, the hind paws move one at a time. The hind paw still down sets the rhythm for walking straight again. We tested many abrupt reversals from rest and in motion to check that neither pair lifts together. The [developer guide](development.md) records the conditions.

**Try it.** Choose Turn or Corner under Replay → Actions. In Prints, green marks the front paws and red the hind paws. `●` means down and `○` means up. Compare 1.18 and 1.40 seconds in Turn. Both hind paws stay down while the raised front paw switches from right to left. An overhead view of a real cat turning sharply both ways at the same speed would help us refine the order.

**Mid-chase.** In Replay → Pair → Chase the leader slows, looks back over a shoulder and takes off again. A chase in the room may end after a single dash or turn just before the furniture. With close friends, look who leads on the way back. They may trade roles depending on the gap and how much they feel like playing.

## G01 Closing the gap between mouth and paw

**Observation.** In [a photo with the paw held high](https://commons.wikimedia.org/wiki/File:Cat_licking_its_paw.jpg), the wrist curls around to bring its inner side to the mouth. In [another with the paw low](https://commons.wikimedia.org/wiki/File:Cat_cleaning_its_paw.jpg), the cat lowers its head to lick the toes. Stills of different cats leave the order and rhythm open.

**In the simulator.** The opposite front paw supports the upper body. The position of the mouth as the tongue extends determines how high the raised paw needs to reach. We chose to start around the bent wrist and then offer the toes lower down. Watch Actions → Lick paw from the side. Does the tongue touch the fur only as it comes out? Does the paw hold still as the head draws back?

As the paw rises, follow the outline from the chest to the elbow. We let the fur and skin here hang a little below the lifted arm, especially as it first swings up. The effect tapers off at the wrist. Try watching the same curve when the cat rolls onto its back and lifts both paws.

Even a cat with a favorite paw varies the speed and pauses. In the room we gave sleepy cats a longer break between wrist and toes, and playful ones quicker, shorter scratches.

**Which part of the tongue touches?** Zoom in on [TeamK’s ginger tabby](https://commons.wikimedia.org/wiki/File:Cat_grooming.jpg). A broad tongue emerges below the upper lip, its tip hidden in the fur. [High-speed footage by Noel and Hu, figure 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC6298077/) shows the tongue extending, spreading to comb the fur, then curling back in. In [footage of a cat drinking milk](https://news.mit.edu/2010/cat-lapping-1112), the tip has already folded backward before it reaches the liquid. The upper surface of that fold makes contact.

Compare Lick paw and Milk slowly from the side in Replay. In grooming, the tip curls after the upward stroke. When the folded tip touches the milk, small ripples spread from the point of contact. With several cats at one dish, the ripples start at slightly different times under each mouth. We would like a clearer side view of how the tongue flexes while touching fur.

## G02 Scratching behind the shoulder with a hind paw

**Observation.** [A feline ethogram](https://www.mdpi.com/2813-9372/1/3/21) describes a seated cat raising a hind paw to scratch its side or behind an ear rhythmically. [A study of head and hind leg coordination](https://pubmed.ncbi.nlm.nih.gov/7843314/) examines movement before, during and after contact. You can see the head give a little and return with each touch.

The first 1.8 seconds of [ROMAN ODINTSOV’s oblique front view](https://www.pexels.com/video/cat-scratching-its-back-6543222/) are especially clear. The low bend in the outstretched hind leg, the hock, hardly moves up or down. The foot beyond it rises toward the back of the shoulder, then swings forward and away. In [Altaf Shah’s front view of another cat](https://www.pexels.com/video/dilute-calico-scottish-fold-scratching-5437817/), around 0.35–1.2 seconds, the leg opens outward, rises, scratches several times and comes down.

**In the simulator.** Raising the hock as high as the toes made the whole leg look cramped. Now both front paws stay down as the cat leans away from the scratching side. The thigh opens outward and the foot swings up and in around a low hock. The knee moves little. The head rocks gently with each touch at the shoulder and the cat rests between bouts.

For licking and scratching we borrowed the posture of a cat being groomed by a friend. From the side the chest draws back toward the hips, rounding the back. The rump spreads softly against the floor before a paw finally rises. Even in a pause the hips stay planted.

Watch the space beneath the lifted knee. We let the soft part of the thigh hang toward the floor while the toes flick back and forth. The curve changes slowly through each flurry of scratches. You can follow it again when the cat rolls onto its back and stretches a hind leg into the air.

**Try it.** Turn on Hind legs in Actions → Scratch. The toes reach the shoulder around 0.90 seconds and leave around 0.98. In Komugi’s case the hock opens from about 58° to 109° in that instant. The knee changes only from about 98° to 107°. Pause and choose Yuki at the top to compare builds. Uncertainty about camera angles and playback speed leaves the finer timing between knee and hock and the pace of repetition open to review.

## R01 Listening and rolling over while lying down

**What looked odd.** Both front paws used to rise together halfway through a roll and everything from shoulders to hips turned in unison. A flattened ear left a second triangular outline behind. Its fur was attached to the head. The fur now moves with each ear and whisker tips touching the floor follow its surface.

### What the footage shows

Relaxed cats vary wonderfully in when they stretch their front paws and how they turn.

| Footage and time | What to watch |
| --- | --- |
| [Nesnad, indoors from above at an angle](https://commons.wikimedia.org/wiki/File:Tonkinese_cat_rolling_around_-_Japan_-_2025_mar_22.webm), 3.5–5.25 s | The cat lies on its side, head down, and extends the lower front paw. The face turns and the chest rises as the paw presses down. |
| [The same clip at 24–31 s](https://upload.wikimedia.org/wikipedia/commons/c/cf/Tonkinese_cat_rolling_around_-_Japan_-_2025_mar_22.webm#t=24) | At 26 s both paws draw to the chest. At 27 s just one extends as the cat rolls to the other side. At 28 s the cat rolls back across its spine. This time the paws rest as the eyes open and the face slowly rises. |
| [Nature Feels, a ginger tabby on grass](https://www.pexels.com/video/close-up-video-of-a-cat-lying-on-the-grass-9134680/), 0–6 and 18–27 s | Outstretched paws draw close to the face. The cat licks a paw and passes it over the face. The nose turns while the cheek rests on the ground. |
| [Ivan Kurmanov, a sofa in profile](https://commons.wikimedia.org/wiki/File:Cat_relaxing_on_a_sofa.webm), 4.47–6.47 s | The shoulders roll, leaving the front paws at different heights. The wrists stay softly bent as just the face turns back to the side. |
| [Shannon McGee, a window from behind](https://commons.wikimedia.org/wiki/File:Cat_body_language.webm), first 3.6 s | In a quiet spell with the body almost still, just the tail tip moves slowly. |
| [Resty Jabines, a ginger and white cat outdoors from above](https://www.pexels.com/video/cat-lying-on-the-ground-5574250/), 0–6.7 s | The front paws stretch, then draw to the chest. The cat rounds its back, rolls belly up and returns to its side. |
| [Artyom Saqib, tiles from near floor level](https://www.pexels.com/video/a-cat-relaxing-on-the-floor-6547499/), 2.4–13.4 s | Cheek down, belly exposed, then the front paws stretch. They stay extended through a yawn and a little rest. |
| [4 ed1toR, a black cat by a window at face level](https://www.pexels.com/video/close-up-of-a-playful-black-cat-rolling-on-its-back-12888335/), 0.9–2.8 and 6.6–10.4 s | The face lifts and the cheek settles again. Later the cat rests facing sideways before a front paw passes over its face. |
| [Hafize Balcı, bare ground from above](https://www.pexels.com/video/a-cat-laying-on-its-back-in-the-dirt-19792260/), 0–2.5 s | A quick shoulder roll exposes the belly. Both paws come close to the chest before the cat rolls back and reaches for the ground. |

[Research on sound localization](https://pmc.ncbi.nlm.nih.gov/articles/PMC4725098/) reports cases where the ears lead the head and gaze toward a sound. [The ethogram](https://www.mdpi.com/2813-9372/1/3/21) also describes movement confined to the tail tip. Tail flick is a menu label. A tail movement alone tells us little about mood.

In [Populin and Yin’s experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC6792787/) a sound from the side moved a cat’s ears even as it kept looking at a light straight ahead. The ear nearer the sound moved particularly far. It is striking to see the eyes and ears point in different directions.

### What to look for in the simulator

- **Breathing.** From an angle beside a sitting cat, watch the chest expand and then the stripes on the flank spread. Each breath lengthens as the cat falls asleep. In Rest → Breathing the whisker tips point forward briefly and the cat shifts weight onto one shoulder without moving its paws. Around seven seconds a twitch runs through the coat from behind the shoulder to the hips. In the room, posture and personality influence which gestures appear and when.
- **Listening.** Hips, chest and cheek settle in turn. The lower ear tilts a little to clear the floor. In a quiet room an ear twitches before the face lifts. Sometimes only the ear turns. If something falls from a shelf nearby, the cat turns toward the sound.
- **Listening while looking elsewhere.** A tap on a toy or a companion’s call turns the nearer ear toward the sound. A beat later it returns. Play Replay → Rest → Side sit slowly around 1.4 and 2.6 seconds. The visible inside of one ear narrows while the nose keeps pointing the same way. We chose to keep a sleeping cat’s cheek down and the ear movements small.
- **Rolling and flicking the tail.** Head, shoulders and hips twist at different times and one wrist folds first. Pause when the chest faces straight up. The hips and both knees still face sideways. The tail barely sways at the base. The tip bends a little later, sometimes stopping quite still.
- **A long roll.** With floor space to spare, the cat rolls across its back onto the other cheek, pauses and rolls back. Sometimes the shoulders twist twice or a front paw stretches out sideways. Lower the camera to face height when Suzu or Luna stops rolling. The eyes open, the paws rest, the face turns with the cheek still down and only then does the chin lift a little.

**Try it with two cats.** Reduce the room to two. While one rolls on the floor, select the other and press Spar. As the approaching cat reaches out, the reclining cat lifts its face with hips still on the floor. When the visitor moves away, the rolling resumes. In Replay → Tease, the seams between floorboards make good landmarks for the hips.

**Where to poke?** Change Front paw to Rump and watch the tail tip. In Cheek the sleeper turns away and lifts a paw to shield the face. We wanted different replies even while lying down. When a cat sleeps curled up in the room, paws and nose are tucked away. A visitor reaches gently for the exposed head, back or rump.

**A pause for an answer.** Swat & run opens with a tap from above. The paw comes back to the floor and the visitor peers into the sleeper’s face. No sign of waking? Two taps from the side. Still nothing? A shorter wait, then two more. From above you can see the elbow open before a sideways sweep. In the room each cat has a favorite stroke and the order varies.

**Ready to run.** In Timid tap the cat hangs back, hips withdrawn, and slowly extends just a paw. Pause as it starts to pull back. Which way are the nose and rump pointing?

**One more try.** In Pair → Pester the paw retreats, waits a moment and reaches out again. Eventually the sleeper flattens its ears, swats repeatedly and rises. Where does the pursuer stop when the fleeing cat looks back? In the room the chase ends if the pursuer cannot catch up. We let temperament, mood and friendship shape how often a cat pokes and how much it takes to provoke a chase.

**Returning the favor.** After a few licks on the forehead, the recipient slowly closes its eyes to slits and leans a cheek against its friend. The dreamy look lasts even through a pause. Watch Groom from the side to see the tongue follow the changing angle of the forehead. In the room the recipient may lift its face in turn while the other lowers its head for a return lick.

### What catches a cat’s eye with its paws tucked away?

[Rita Gupta’s side view](https://www.pexels.com/video/adorable-cat-looking-around-5335454/) shows a gray cat lying down. Watch the nearer white toes. Around 3–7 seconds they barely move while the nose turns quickly, pauses, then turns again. Around 25–28 seconds the cat looks over its shoulder. Whatever caught its attention is out of frame.

Even on its side a cat can have its eyes open. In [Alexander Wark Feeney’s view from tabletop height](https://www.pexels.com/video/close-up-of-a-playful-cat-lying-on-a-table-13113430/), around 6–7 seconds, the cat stretches out a front paw with its cheek still down. Around 9–11 seconds the face returns near the paw and the eyes narrow, then open again.

[A catalog of feline behavior, table 1.A](https://public-pages-files-2025.frontiersin.org/articles/1668835/file/data_sheet_1.pdf/1668835_data-sheet_1/1#page=1) distinguishes sleep from lying with eyes open or half open, even with the head down. In [a study of eye and head movements toward sounds and lights](https://pubmed.ncbi.nlm.nih.gov/23749194/) the head sometimes moved first. The delay varied with the stimulus and the size of the turn.

In a loaf or side sit, our cats occasionally open their eyes, study one spot and turn to another. Eyes and face follow a passing cat or toy. After listening while lying down or lifting the head between rolls, they watch things go by with hips still planted. We chose how often they look around and how long they keep looking after something stops.

In Replay → Rest → Loaf, a ball of yarn rolls in after the cat has looked in two places. Watch at normal speed and then half speed. Where is the ball when the nose points farthest down? Simultaneous front and side views of a toy crossing a real cat’s path would let us compare how close it comes before the chin tucks in.

### From the last step to sitting down

In Replay → Rest → Sit a cat walks up, sits, takes a breath and walks on. At half speed follow the paw left behind on the last step. The cat finishes planting its feet before drawing them under its rump one by one.

As the hips settle, fur and flesh spread a little against the floor. In a loaf the weight moves from rump to belly. In a roll it moves from flank to back. Near floor level, follow the changing sliver of space beneath the body.

From the side, watch the curve just ahead of the hind legs. In our model this loose fold follows the hips a little late with each step. It comes to rest as the cat stops. When the cat rolls onto one side the fold still hangs toward the floor. On the back it settles closer to the ribs.

Watch a cat settle on its side from the same low angle. In an early version the head came to rest and then the cheek grew wider. Now the lower cheek hangs as the head tips. The lowest hairs touch first and bend along the floor. As the head settles, more of the cheek comes to rest beside them. We kept the curve of the cheek on our leaner cats and let it hang a little farther on the rounder ones.

Invite a loafing cat to a spot a little way off. The chest rises before the hips lift. The cat turns toward its destination and sets off.

### Choosing a sleeping spot and setting activity levels

Select a cat on the floor and press Sleep. A few short steps turn it around to choose a direction before lying down. On the sofa or in a box it curls up in place to stay safe. Standing cats settling of their own accord on the floor or in a sunbeam sometimes circle too, given space. As a guide, expect a turn about 60% of the time at Standard activity, 35% at Low and 20% at Very low. Beside a friend or a wall they curl up directly. The size and speed of the turn still need comparison with footage.

On the sofa or bookshelf, watch a cat surveying the room fold its paws under its chest and narrow its eyes. On the shelf the tail hugs the body to fit between objects. On the sofa both hind legs sometimes slip to one side. Some cats climb down after a rest. Others curl up and stay. We let sleepiness, personality and room activity shape the length of the stay and the moment of falling asleep.

The cat slows over the last half step and waits for all four paws to settle. Knees and wrists fold before the belly lowers into a curl. From near the floor, watch the shoulders rise and fall ever so slightly with each breath.

**Back to back.** With friends like Komugi and Suzu, watch the space behind the first cat to curl up. Given room, the other may circle around, bring its feet together and close the last gap as the hips settle. From above, both faces and tails point outward. One may stretch while the other stays curled.

Here only the newcomer closes the gap. Might a real sleeper shift a shoulder to make room too? We would like footage starting just before the two backs touch.

**A pillow for the chin.** Look at the two drawings of a cat on its belly in [Table 5, poses 6 and 9](https://www.uni-vechta.de/fileadmin/user_upload/Biologie/Nicole_Warlich-Zach/pets-01-00021-v2.pdf#page=16). In the first, the head stays up. In the sleeping pose, the chin comes to rest on a paw or the ground. Sometimes a friend makes a good pillow too. In [Crowell-Davis and colleagues’ photograph, Figure 6](https://katzen-verstehen.at/wp-content/uploads/2013/04/social-organization-of-the-cat.pdf#page=4), one farm cat rests its head on the other.

In Replay → Play → Cat tunnel, choose Nap together and look in just above the rim. Each cat slips one front paw a little farther forward. The chin sinks onto it and the closed lids soften into shallow curves. Watch how little the nose moves as the ribs expand. In Squeeze in, we let the third cat rest its chin where the two necks meet. We chose the order of these movements. A side view of two cats falling asleep together would help us see when they shift their paws to take the weight.

**Shoulder to shoulder.** Close friends sometimes sit together while awake. One comes around from behind, twisting slightly inward as the hips lower. Chest and shoulder lean in, hips stay out and the neck turns forward again, bringing shoulders and ear tips close. Eyes and ears turn together toward a bird, another cat or the viewer. The tails drift outward, clear of the gap. An inside paw may rise for a pat on cheek or shoulder. One cat may lean in to lick upward from cheek to ear base. Try Replay → Pair → Sit together and Seated play to see the shared gaze, play and grooming.

Under Relax, change Activity level to Low or Very low. The whole room grows quieter as the cats choose longer naps at the same playback speed.

### Holding a plush toy tight

In Replay → Plush toys, lower the camera to see the cat’s profile. The shoulders dip, the mouth opens a little and the lower jaw closes around the cloth. The toy is still on the floor. As the head rises the toy lifts clear and a moment later turns in the mouth.

Watch the mouth again at the end of the walk. The cat stretches its neck and lowers its face until the toy lands on its back. For one breath the cat holds on, then relaxes the jaw and lifts its face.

We gave the sleeping embrace a little hesitation before release. The lower paw catches the toy and the upper one wraps around the far side. As the wrist curls inward, the cloth gives and the back rounds. Eventually the grip loosens, then tightens again in sleep.

With the bunny, watch the space between the cat’s cheek and the toy’s ears. One ear folds against the cheek as the toy comes close. Before taking an edge of cloth in its mouth, the cat turns toward the seam and gently brings its mouth to it.

A cat craving affection or sleeping with an old favorite may keep the cloth in its mouth. As it lets go, the cheek settles lower against the toy and the lower paw stays underneath. We linked this gesture to personality to give each cat a little individuality. In real footage we would like to see which comes first, the cheek touching cloth or the paw tightening.

### Stretched out, belly up and rolling off the edge

**What the sources tell us.** [Table 5 of a feline ethogram](https://www.uni-vechta.de/fileadmin/user_upload/Biologie/Nicole_Warlich-Zach/pets-01-00021-v2.pdf#page=15) describes sleeping curled with the head at the flank, on one side with limbs extended away from the body, or on the back with the belly up, sometimes tilted slightly sideways. [An EFSA report](https://pmc.ncbi.nlm.nih.gov/articles/PMC10500269/) describes curling up to conserve warmth. [Cats Protection](https://www.cats.org.uk/cats-blog/do-cats-dream) describes small ear and paw movements during REM sleep. What a cat might be dreaming remains a mystery.

In [a Neko no Kimochi survey](https://cat.benesse.ne.jp/withcat/content/?id=174044), owners recalled cats rolling off bay windowsills or cage tops in their sleep and casually grooming after missing a jump onto a shelf. [Research at Yamaguchi University on the righting reflex](https://www.yamaguchi-u.ac.jp/weekly/48407/index.html) found that the upper body including the head finished turning before the lower body. We took that order as a guide for recovery after rolling off an edge.

**In the simulator.** In a curl the inner paw slips under the chin. The nose turns toward the flank and the tail curves around the outside of the cheek. Watch Yuki from near floor level during a sideways nap. The cheek rests on the floor, nose turned toward the two wrists. The lower hind leg extends while the upper knee bends a little, leaving the feet staggered on the floor.

Even Suzu and Luna, who love rolling, only occasionally sleep belly up. The chest turns farther than the head and the front paws fold loosely over the ribs. The hips stay tipped to one side and both hind feet stay down as the face slowly turns back.

**A morsel or a mouse?** In Replay → Rest → Nap, watch the whiskers as the camera moves closer. The corners of the mouth draw in and the chin works three times, a little less each time. A moment later one paw reaches out. The wrist curls as if something had just slipped between the toes. Finally a shoulder gives a quick start and the paw follows. The eyes stay shut throughout.

We imagined these little scenes and put them together for Replay. In the room you may catch just one of them between long stretches of quiet breathing. We would like to compare close views of the face and front paws in the same shot. How often does a whisker move first?

The colder the room, the more often cats curl up. In a sunbeam the cold has no effect. Cats curl up in boxes, on furniture and in crowds. Carrying a toy gives a cuddle priority.

On the highest platform of the cat tree or wall steps, a restless sleeper may very occasionally roll over the edge. This only happens with the steps and landing below clear of cats. About two seconds beforehand an ear and a front paw twitch twice. Eyes still shut, the chin and paw jerk, the shoulders unwind sideways and the hips follow. At the edge the eyes fly open. The cat gathers its hind legs, rights chest then hips and lands near the platform. Suzu and Luna often sit straight down and lick a paw as if to cover the whole business up. The sources leave open whether a twitch can cause a fall. We staged this sequence and chose how often it happens to each personality.

## J02 Climbing wall steps and defending a sleeping spot

**What looked odd.** Skipping a step sometimes sent a head or paw straight through a shelf above. On the cat tree, the moment a visitor reached the platform below a sleeper, both would stand and face each other before a single paw came out.

### What the footage shows

| Scene | What to watch |
| --- | --- |
| [From tree to wall shelf, side view](https://cdn.shopify.com/videos/c/o/v/190136d7dbc1452c926468545986e15a.mp4#t=3.3), 3.30–3.87 s | Head and chest rise. By the time the hind paws lift, the front paws have cleared the edge. They support the cat as the hind paws tuck under the belly. Then the cat looks up at the next step. |
| [To the next step, oblique side view](https://cdn.shopify.com/videos/c/o/v/5b0afeb114004946a2099058d09bc3a9.mp4#t=49.2), 49.2–51 s and [climbing bookshelves, side view](https://www.pexels.com/video/a-cat-jumping-up-the-book-shelves-6853186/), 0–0.83 s | At a low step the cat climbs. Front paws go up one by one with both hind paws still below. Then the hind paws follow one at a time. |
| [Two levels of a cat tree, side view](https://www.youtube.com/watch?v=FljvtvWt4TI&t=6s), 0–8.5 s | The upper cat lies still until the lower one leans out from behind a post. Only then does the face turn and the upper body rise a little. |
| [A reclining cat swats back, side view](https://tenor.com/view/cat-smacking-cat-gif-gif-25109842), 0.33–0.89 s and [wall shelves from below](https://cdn.shopify.com/videos/c/o/v/de58d6d643c142429192796fb56a4dd0.mp4#t=53.5), 53.5–55.6 s | On floor and shelf alike, the defender keeps its hips down and sweeps one front paw out just as the other cat catches the edge. |

The wall shelf clips come from [PetOMg’s product videos](https://petomg.com/en-au/products/cat-shelves-set-cat-wall-furniture?variant=43182555398316).

**In the simulator.** Jumping between steps, the cat lifts its chest while the hind legs push, carries folded wrists over the edge and then extends the front legs. Only the last low rise (15–16 cm) calls for climbing, front feet then hind. On the tree a peek from one level below may leave the sleeper curled up and the visitor may give up and descend. Only when a paw hooks over the rim does the sleeper lift its head and swat with one paw. A win means going straight back to sleep. Giving way to a persistent visitor or both cats slipping are endings we added for the room.

### Hind paws on the way down

- [Descending small steps, oblique side view](https://cdn.shopify.com/videos/c/o/v/5b0afeb114004946a2099058d09bc3a9.mp4#t=62.7) (62.7–65.6 s). The hind feet catch up before the next front paw reaches down. On the final step the cat looks up with both front paws below and both hind paws above.
- [From a wall shelf to a lower platform, side view](https://cdn.shopify.com/videos/c/o/v/190136d7dbc1452c926468545986e15a.mp4#t=26.5) (26.5–27.8 s). The cat peers down, leaving its hips on the shelf as it reaches a long way down with the front legs.

**Try it.** After climbing Wall steps or Cat tree, choose the same item again to come down step by step. Press `J` to jump straight to the floor. Watch from the side in Follow. On the first low step the hind feet support the body from above. At larger drops the front legs reach beyond the edge for a short hop. Left to themselves, playful cats tend to jump straight down and keen nappers favor the slow route.

## R02 What happens when the hand stops?

**What looked odd.** Stepping through Pet from the front, we saw the palm cross the eyes and nose. Sometimes a reach toward the hand lifted both paws above the ears, leaving the cat precariously balanced on its hind feet.

**Source and interpretation.** [Haywood and colleagues (2021), table 1](https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2021.714143/full) describe waiting for a cat to touch the hand, stroking gently around cheeks and ear bases, then pausing every 3–5 seconds to see if the cat leans in again.

We changed the path so the pads of the fingers follow the forehead to one cheek. The cat watches the approaching hand and narrows its eyes as the cheek leans in. Lift the fingers mid-stroke and the eyes open. The face tilts again for the next stroke. In Follow, drag the hand in front of the chest and wait. The cat shifts its weight onto one front paw before gently touching the hand with the other.

**Try it.** Choose Pet in Follow. Does the palm obscure the face? Do the head tilt and eyelids return to rest when the hand leaves? Once a paw reaches out, drag slowly from side to side. Watch for the supporting paw suddenly lifting or changing places.

## R03 Running, crouching or freezing at thunder

**Sources.** [An owner survey on weather and cat behavior (Palestrini and colleagues, 2022)](https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2022.973574/full) reports wide variation in storm responses, including fear of noise and hiding. The [2021 AAHA/AAFP feline life stage guidelines](https://journals.sagepub.com/doi/full/10.1177/1098612X21993657) describe a head below the body, ears flattened sideways and a tail tucked low among signs of fear or tension. A cat may freeze or bolt.

**In the simulator.** During a Storm, lightning first draws attention to the window. Reactions diverge when thunder reaches the room a little later. For a distant rumble some cats simply turn an ear.

| Response | What to watch |
| --- | --- |
| Run | The tail hangs low. Some cats dash behind the sofa or into a box. Others stop, change direction and run again. |
| Crouch | Shoulders and hips drop, wrists fold and the chin comes close to the paws. The tail hugs the flank and only the face turns to the window. |
| Freeze | Head up, ears flat, gaze and tail still. Only the faintest breathing remains. |

### Separating the flash from the sound

[A review of feline eye examinations](https://pmc.ncbi.nlm.nih.gov/articles/PMC11148898/) describes blinking and pupil constriction in bright light. [A review of feline emotion and posture](https://journals.sagepub.com/doi/full/10.1177/1098612X18771206) (figure 5) shows pupils widening and fur rising together in surprise. Playful excitement can do this too, so we avoid inferring fear from pupil size alone.

We gave the simulator two stages. A nearby flash brings a blink and the pupils narrow sharply. With the thunder the pupils widen according to the strength of the startle. Fur puffs out along the lowered tail and slowly settles.

**Try it.** Choose Sky → Storm. Compare escape routes in Room view. In Follow, watch how low the shoulders and chin come in a crouch and how the eyes change. When a real cat relaxes after freezing, do the ears, head or feet move first? That is our next question for the footage.

## R04 Can the eyes follow birds and raindrops?

**Dawn and dusk.** [A seasonal study of indoor cats](https://www.sciencedirect.com/science/article/pii/S1558787821000575) and [activity measurements in pet cats](https://pmc.ncbi.nlm.nih.gov/articles/PMC11053832/) describe a tendency toward more movement and play at dawn and dusk. When the sun nears the horizon in the room, play and exploration become more likely next choices. A very sleepy cat can still sleep and a nap continues undisturbed.

**At the window.** We drew on [a survey of what cats watch through windows](https://pubmed.ncbi.nlm.nih.gov/16468948/) and [Schötz’s preliminary study of 257 calls from cats watching birds](https://www.lunduniversity.lu.se/publication/60fb046d-0955-4885-adfa-73de254500e6). When a bird lands on the daytime sill and hops, ears and face turn and the mouth moves with a short chatter. On wet days, inspired by [an account of a cat fascinated by drops on glass](https://www.reddit.com/r/CatsUK/comments/1qt7vi9/anyone_elses_cat_become_obsessed_with_watching/), we have the eyes follow the actual path of a sliding drop. When it pauses within reach, the pads stretch toward the glass.

**Sharing a glance.** Sometimes a pair of butterflies crosses the room. Watch a seated cat beside a walker. The seated cat can follow a butterfly with its eyes and ears while the walker takes a few more steps before turning to look. We give the two cats the same moving point to watch, then let each decide when to look away. It is a little scene we staged to make the difference in timing easier to see.

### Eyes and mouth up close

Move close to the face in Follow. At an angle the pupil used to seem to float in front of the iris. Fur broke up the line of the mouth beneath the nose.

Using [the CFA’s illustrated American Shorthair guide, pages 9–13](https://cfa.org/wp-content/uploads/2024/06/american-shorthair-full-presentation.pdf#page=9) and [GPS 56’s photograph of a ginger tabby](https://commons.wikimedia.org/wiki/File:Ginger_Cat_%2815421086046%29_%28New_Zealand%2C_2014%3B_cropped_2026%29.jpg), we tapered the upper lids toward both corners, rounded the lower lids and gave the profile a gentle curve from forehead to nose. Pupil and iris share one smooth surface. As the pupil widens at night or in darkness, its travel narrows to keep the rim and whites from turning inside out. A continuous surface runs from nose to chin, with mouth lines and whisker roots following the round cheeks.

**Closing and opening.** In [measurements of the upper eyelid](https://pubmed.ncbi.nlm.nih.gov/7472326/) a spontaneous blink drops quickly and returns a little more slowly. We gave the cats this delay and hid the catchlight just before the eye closes fully. The occasional long, relaxed eye closure is our addition.

**Sniffing and calling.** In [AnatGutman’s close-up](https://commons.wikimedia.org/wiki/File:Detail_of_the_nose_of_a_cat.jpg) a fine groove runs outward from the round part of each nostril. When sniffing near the floor, the nose moves with the surrounding fur and the mouth stays shut. The pace and scale are provisional. Compare the flehmen response, when the head comes up after a sniff and the mouth opens a little.

The lower jaw moves with a meow and the mouth stays closed for a trill. If a yawn follows Stretch, move close from diagonally in front. The eyes close, the jaw drops wide and a moment later the tongue tip curls.

**Try it.** Switch between daytime sun and rain in Sky and choose Watch the window. Compare the direction of the face when the bird hops with the positions of chin and paw pads as a drop slides. Lower the camera to face height and compare pupil size and reflections by day, at night and with Lights out.

## More movements to explore

Here are some other gestures in the room and the questions we want to take back to real footage. As comparisons become available, we will give these motions their own sections.

| Motion | In the simulator | What to look for next |
| --- | --- | --- |
| Sprint | The hips extend first and the shoulders follow. The front legs tuck under the chest as the hind legs sweep forward around the outside. | From the side, does the rhythm of rounding and shortening the back, then stretching it fully, feel right? |
| Chasing balls and mice | The cat spots a falling toy, runs, drops low and either pounces from a distance or reaches with one paw up close. | Can you see the still moment of taking aim before the burst of speed? |
| Sharpening claws | Hind paws stay back. The chest lowers for the floor or stretches up for a wall, post or sofa arm. The cat reaches for a cushion from the seat. Front paws pull in turn, wrists lifting only on the return. | Do paws sink into the base near the post? Do marks track the toes on a tilted cushion? Does the shoulder recoil as fabric tears? |
| Tugging a plush toy | As the cloth tightens, a cat steps back hind feet first or twists its neck to pull. A sleepy cat or close friend may let go. If both hold on, the seam rips and stuffing flies. | Replay → Tug always reaches the tear. From above at an angle, watch one nose follow the other cat’s head shake a beat later and the paws reset with scraps still in the jaws. |
| Stealing a toy | A thief from behind lowers its shoulders. From the front or side it looks away, then dives for an edge just before passing. The owner may turn away and swat with the free paw. | Slow down a snatch under Swat. Watch the owner’s nose. Who moves their neck first in a theft and in a dodge? |
| Tearing shoji paper | Walking along the sill, the nearer paw shoots sideways. After several panes the cat may stop to admire a hole. Before poking its head through, it pulls its nose back and shifts forward. | How much weight shifts to the opposite paw first? Where does the next step land after the paw comes free? |
| Cuddling and finding a favorite | As the cat lies down the lower paw takes the toy from the mouth and the upper wrist wraps around it. After waking the cat turns its head and goes back to find that toy. | On either side, can we still see the toy past cheek and paw? Is the angle of pickup natural near a wall? |
| Loaf and side sit | The wrists tucked under the chest can be slightly staggered. In a side sit both hind legs flow to one side. | How deeply do the wrists fold? Which way do the hips settle? |
| Stretch and yawn | On waking, one paw glides out first with the shoulder on that side. Even a cat with a strong preference may lead with the other paw or stretch both together. | Watch Stretch from above at an angle. Switch cats to compare paw position, chest twist and the arch of the neck from an upward stretch into a yawn. |
| Gaze, staring into space and flehmen | Cats fix on passing things, half close their eyes in boredom, stare suddenly at an empty patch near the ceiling or freeze with mouths ajar after sniffing. | Look for tiny ear movements during a stare and the pause before looking away. |
| Cat tunnel | The nose bobs at the entrance. The head ducks to enter. A resting cat leaves a tail outside. A second cat lands on top, denting the fabric, and peers over the rim. | As the nose clears the rim, which lowers first, shoulders or hips? How does the fabric give under each pair of landing paws? |
| Tunnel window and shared naps | Ears appear in the middle opening, then eyes and nose. Of two cats entering opposite ends, one turns with tail curled and they sleep cheek to cheek. A tap on a tail tip opens a pair of eyes just as a third face appears in the gap. | In a tight turn, which tucks in first, head or tail? Does a sleeper make a little room without waking? |
| Boxes, sleep and company | Front and hind paws clear the rim in turn before curling up. Friends sleep close. Less compatible cats keep apart or warn each other off. | Do hips or legs pass through the walls of a small box? Where do backs and shoulders meet? |
| Snacks, milk and spilled water | Dishes descend gently, staying level. The chin lowers as milk runs low. When water spills underfoot, the cat steps around to the edge of the puddle and stretches its neck almost to the floor. Small ripples spread from the spot where the folded tongue tip touches the water. | How do lapping speed and neck movement change from first sip to last? |
| Sharing a dish | Three heads used to overlap as the milk fell. Now each chin lifts a little and the tongue reaches near its own rim. A face intruding by a feeding cat’s nose can provoke flattened ears and a raised head, a swat at the cheek with the nearer paw or a shoulder shove side by side. | Compare sharing and squabbling in Replay → Pair → Snack time. In Milk for two and Milk for three, where does the newcomer fit its face? Where do the tongues reach as milk runs low? In a dispute, does the head or paw lift first? |
| Figure eights, interruptions and litter | Head, flank and tail rub in an arc around feet or a hand. A cat deliberately sits on an open laptop or paws at litter and freezes with a solemn face. | How far do the hips lean inward during a rub? How quickly does the paw return when covering litter? |
| Eyes in the dark | Lights out brings stealthy steps and midnight races. Eyes reflect light only when facing the camera. | Watch the rhythm of a low stalk and the angle where a slight turn loses the reflection. |
| Bookshelf antics | For the roughly 89 cm shelf the front paws rise earlier than for the sofa. The cat looks down before descending and tests an object with one paw before pushing it off with the same paw. | Do the gaze and lowering neck follow the falling object together? |
| A falling object hits | A ball of yarn brings a flinch and eyes following the bounce. A vase or plant can bring squeezed eyes and a head shake. We treated the pot of soil as heaviest, varying how deep the cat ducks and how long it waits to look up. | Switch between vase and plant under Replay → Reactions → Bonk! Do the eyes open before the head stops shaking? |
| Chasing the culprit | Fur rises along the back. The cat looks up at the shelf and calls once. That may settle it, or the cat may track the jumper and chase after landing. We use personality, mood and friendship to decide. | Compare Frame · Anger and Frame · Chase. How does the gap change when the leader glances back? |
| Feather wand | A feather at the cheek brings a head tilt and narrowed eyes. The nearer paw bats a moving feather. | Compare footage to see when a cat keeps reaching with the same paw and when it switches. |
| Bent fur, shedding and bedhead | Fur bends under the fingers, loose hairs drift through the light and a long nap on one side leaves a telltale patch on waking. | Does the coat bend with the grain? How long does a shake or a wash take to smooth it? |

---

For source organization, joint and contact checks, and how to add a comparison film or notebook entry, see the [developer guide](development.md) and [roadmap](roadmap.md).
