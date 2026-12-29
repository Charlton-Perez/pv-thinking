vortexTab({
  id: 'tropopause', title: 'Tropopause PV anomaly', amp: 'ampT', range: [-30, 30],
  ampLabel: 'Tropopause potential temperature anomaly',
  heading: 'What does a dip or bulge in the tropopause do to the flow?',
  intro: 'Lowering the tropopause brings high-PV stratospheric air down (a positive PV anomaly). Raising it does the opposite. Everything else you see, from the winds to the surface pressure, follows from that and from balance.',
  presets: [
    { label: 'Fig. 15a: lowered, −24 K', fig: 'Fig. 15a', set: { ampT: -24 }, paper: [-41, 1.7, 15] },
    { label: 'Fig. 15b: raised, +24 K', fig: 'Fig. 15b', set: { ampT: 24 }, paper: [13, -0.6, 6] }],
  tasks: [
    'Switch between Figs 15a and 15b. The anomalies are equal and opposite. Are the surface winds?',
    'Follow the potential temperature contours above and below the lowered tropopause. Where are they packed together, and where are they pulled apart?',
    'Halve the radius of the anomaly. What happens to the wind at the tropopause, and what happens at the surface?',
    'Make the troposphere more stable. Why does the surface feel the anomaly less?'],
  method: [
    'The PV is fixed on each potential temperature surface, with one value in the troposphere and a larger one in the stratosphere. The tool then finds the only circular vortex in gradient-wind and hydrostatic balance that has that PV. The potential temperature at the ground is held at its undisturbed value, so the pressure and wind there are free to change.',
    'The set-up follows Hoskins, McIntyre and Robertson (1985) and Thorpe (1985). The anomaly is specified against potential radius, so a cyclone looks narrower than its nominal radius and an anticyclone looks wider. The atmosphere is undisturbed at the edge of the domain, 5,000 km out, and pressure anomalies are relative to that edge.']
});
