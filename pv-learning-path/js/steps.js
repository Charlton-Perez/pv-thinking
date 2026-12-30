/* The content of the path: edit the words here.
   tools:  ids registered in ../pv-website/js/tabs. A tool that is not there yet shows a labelled place instead.
   ground: what that tool assumes at the ground.
   do:     [task, index into tools].
   checked: false shows a "not checked yet" note under the statement. Set it to true once a lecturer has agreed it. */
(function () {
  'use strict';
  const doi = (d, who, what) => ({ who, what, href: 'https://doi.org/' + d.replace(/</g, '%3C').replace(/>/g, '%3E') });
  const HMR = doi('10.1002/qj.49711147002', 'Hoskins, McIntyre and Robertson (1985)', 'On the use and significance of isentropic potential vorticity maps');
  const none = 'There is no ground here. The atmosphere goes on in every direction.';
  window.PATH_STEPS = [
    { slug: 'step-1', name: 'Follow the PV', q: 'What stays the same as air moves?', checked: true,
      claim: 'When an air column is stretched, its potential vorticity increases.', answer: false,
      why: 'Stretching spins the column up and makes it less stable, and the two changes cancel. Without heating or friction, PV stays the same.',
      tools: [
        { id: 'stretch-column', title: 'Stretch a column', ground: 'Not included. The column is in the free atmosphere.' },
        { id: 'pv-advection', title: 'PV advection', ground: 'Not included. The wave is in the free atmosphere.' }],
      do: [['Stretch the column to double its depth, then squash it to half. Watch spin and stability trade off while PV stays the same.', 0], ['Predict what happens to PV if the top of the column is warmed more than its base. Then try it with the heating slider.', 0], ['Follow the stratospheric air for three days. On which map does it keep its PV, the 320 K surface or the 300 hPa surface?', 1]],
      refs: [HMR] },
    { slug: 'step-2', name: 'Invert an anomaly', q: 'What winds and temperatures come with a PV anomaly?', checked: true,
      claim: 'A PV anomaly confined to the tropopause can come with winds at the ground.', answer: true,
      why: 'The induced balanced flow can reach all the way to the surface.',
      tools: [
        { id: 'tropopause', title: 'Tropopause PV anomaly', ground: 'The potential temperature at the ground is held at its undisturbed value, as in Fig. 15 of Hoskins, McIntyre and Robertson (1985). Pressure and wind there are free to change. Thorpe and Bishop (1995) suggest that a fixed geopotential may suit the ground better. With that choice, inversion alone would give no wind at the ground.' },
        { id: 'surface', title: 'Surface temperature anomaly', ground: 'You set the potential temperature at the ground. It is the anomaly.' }],
      do: [['Load Fig. 15a, then Fig. 15b. The two anomalies are equal and opposite. Are the surface winds?', 0], ['Load Fig. 16a. At what height is the wind strongest, and how does that compare with Fig. 15a?', 1], ['Make the troposphere more stable. Which part of the circulation weakens most?', 0]],
      refs: [HMR, { who: 'Thorpe (1985)', what: 'Diagnosis of balanced vortex structure using potential vorticity. J. Atmos. Sci., 42, 397–406' }] },
    { slug: 'step-3', name: 'PV as charge', q: 'How far does an anomaly reach, and how do several add up?', checked: true,
      claim: 'Two anomalies of equal strength reach equally far down, however wide they are.', answer: false,
      why: 'Wide anomalies reach deeper than narrow ones. Weak stability and strong rotation also increase the reach.',
      tools: [{ id: 'pv-charge', title: 'PV as charge', ground: none }, { id: 'pv-superposition', title: 'Adding anomalies', ground: none }, { id: 'pv-dielectric', title: 'Tropopause as dielectric', ground: none }],
      do: [['Change the radius from 300 to 900 km and read the height axis. How does the depth of the response change?', 0], ['Load the equal and opposite pair. Where is there no wind in QG? Is that still true in Ertel?', 1], ['Put an anomaly below the tropopause. Why do QG and Ertel disagree even far away?', 2]],
      refs: [doi('10.1002/qj.49712051710', 'Bishop and Thorpe (1994)', 'Potential vorticity and the electrostatics analogy: Quasi-geostrophic theory'), doi('10.1002/qj.49712152612', 'Thorpe and Bishop (1995)', 'Potential vorticity and the electrostatics analogy: Ertel–Rossby formulation'), doi('10.5194/adgeo-15-47-2008', 'McIntyre (2008)', 'Potential-vorticity inversion and the wave-turbulence jigsaw'), doi('10.1175/JAS-D-20-0143.1', 'Egger and Hoinka (2021)', 'Piecewise potential vorticity inversion without far-field response? A challenge to the idea of action at a distance')] },
    { slug: 'step-4', name: 'Rossby waves', q: 'Why does a ripple on a PV gradient travel?', checked: true,
      claim: 'In a Rossby wave, air travels along with the wave pattern.', answer: false,
      why: 'Relative to the mean flow, air moves northward or southward but is advected along with the flow.',
      tools: [{ id: 'rossby', title: 'Rossby waves', ground: 'This tool shows a single level, so the ground does not appear.' }],
      do: [['Press “2. Induced winds” and use the winds around one anomaly to predict where the crest goes next. Then press “3. Push on the PV” to check.', 0], ['Compare the two views. Do the marked parcels travel with the crests?', 0], ['Choose a wavenumber and predict the westerly wind that holds the wave still. Then press “Make this wave stationary” to check.', 0]],
      refs: [HMR, { who: 'Hoskins and James (2014)', what: 'Fluid Dynamics of the Mid-Latitude Atmosphere. Wiley' }] },
    { slug: 'step-5', name: 'Baroclinic growth', q: 'How do two waves make each other grow?', checked: true,
      claim: 'Growth is fastest when upper cyclonic anomalies sit directly above warm surface air.', answer: false,
      why: 'The upper anomalies have to sit upstream of the surface ones. Then the winds of each wave keep the other in step and make it grow.',
      tools: [{ id: 'baroclinic', title: 'Baroclinic growth', ground: 'The ground is flat and no air passes through it. Its temperature anomaly is the lower wave. The mean wind there is zero, and it increases steadily to the lid.' }],
      do: [['Start the upper wave to the west, then to the east. Which way grows at once, and which decays first?', 0], ['Shorten the wavelength until growth stops. What has become too weak?', 0], ['Change the shear. Does the fastest-growing wavelength move?', 0]],
      refs: [HMR, { who: 'Eady (1949)', what: 'Long waves and cyclone waves. Tellus, 1, 33–52' }, doi('10.1002/qj.49709239303', 'Bretherton (1966)', 'Baroclinic instability and the short wavelength cut-off in terms of potential vorticity'), doi('10.1002/qj.200413059610', 'Heifetz, Bishop, Hoskins and Methven (2004)', 'The counter-propagating Rossby-wave perspective on baroclinic instability. I: Mathematical basis')] },
    { slug: 'step-6', name: 'Add heating', q: 'What does latent heat release do to PV?', checked: true,
      claim: 'Latent heating raises PV throughout a cloud.', answer: false,
      why: 'PV rises below the level of strongest heating and falls above it.',
      tools: [{ id: 'heating', title: 'Heating profile', ground: 'The potential temperature at the ground is held fixed, with no heating and no friction there. Surface pressure and wind are free to respond to the PV above.' }],
      do: [['Look at the “Deep cloud” heating profile and predict where PV will rise and fall. Then press “Heat the air” and check at 24 hours.', 0], ['Compare “Low heating” with “High heating” after 24 hours. Which gives the deeper surface low, and why?', 0], ['Choose “Low heating” and follow air that starts at 2 km. What happens to its PV as it rises through the cloud?', 0], ['Choose “Clouds in a cutoff cyclone”. Does the heating destroy the cyclone you met in step 2?', 0]],
      refs: [{ ...HMR, what: HMR.what + '. See section 7 and Eq. 74' }, { who: 'Haynes and McIntyre (1987)', what: 'On the evolution of vorticity and potential vorticity in the presence of diabatic heating and frictional or other forces. J. Atmos. Sci., 44, 828–841' }, { who: 'Davis and Emanuel (1991)', what: 'Potential vorticity diagnostics of cyclogenesis. Mon. Wea. Rev., 119, 1929–1953' }, doi('10.1175/1520-0493(1996)124<0849:APVBSO>2.0.CO;2', 'Stoelinga (1996)', 'A potential vorticity-based study of the role of diabatic heating and friction in a numerically simulated baroclinic cyclone')] },
    { slug: 'step-7', name: 'Read a real map', q: 'Can you find all of this in the real atmosphere?', checked: true,
      claim: 'On a tropopause map, low potential temperature marks a lowered tropopause and cyclonic flow.', answer: true,
      why: 'A lowered tropopause sits on lower potential temperature surfaces, and it is a positive PV anomaly.',
      tools: [{ id: 'tropopause-map', title: 'Tropopause map', ground: 'Nothing is inverted here, so the tool makes no assumption about the ground.' }],
      do: [['Climb the level explorer from 280 K to 500 K. Where does each surface cross the tropopause?', 0], ['Go back to “Tropopause temperature (θ)” and click a dark blue patch that reaches towards the equator. What do the tropopause and the potential temperature lines do in the section?', 0], ['Choose the October 1987 storm and step back to 15 October, 12:00 UTC. Is the upper anomaly upstream of the surface low, as in step 5?', 0], ['Return to the latest map and start a prediction. Use the tropopause and the low-level warmth to place a surface low, then compare it with the analysis.', 0]],
      refs: [doi('10.1175/1520-0493(1998)126<2555:UTMTDM>2.0.CO;2', 'Morgan and Nielsen-Gammon (1998)', 'Using tropopause maps to diagnose midlatitude weather systems'), doi('10.1002/j.1477-8696.1988.tb03890.x', 'Hoskins and Berrisford (1988)', 'A potential vorticity perspective of the storm of 15–16 October 1987'), doi('10.1002/qj.49711950903', 'Thorncroft, Hoskins and McIntyre (1993)', 'Two paradigms of baroclinic-wave life-cycle behaviour')] }
  ];
})();
