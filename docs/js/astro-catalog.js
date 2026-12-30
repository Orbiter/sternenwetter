// Curated offline astrophotography catalog with an extensible source registry.
// Future online providers (e.g., Simbad, CDS, Telescopius) can plug in via registerSource().
globalThis.AstroCatalog = (() => {
  // Compact tuples: [id, name, aliases, type, raHours(J2000), decDeg(J2000), mag, sizeArcmin]
  const MESSIER = [
    ['M1', 'Krebsnebel', 'Crab Nebula NGC 1952', 'Supernova-Überrest', 5.575, 22.017, 8.4, 6],
    ['M2', 'Kugelsternhaufen M2', 'NGC 7089 Wassermann', 'Kugelsternhaufen', 21.558, -0.823, 6.5, 16],
    ['M3', 'Kugelsternhaufen M3', 'NGC 5272 Jagdhunde', 'Kugelsternhaufen', 13.703, 28.377, 6.2, 18],
    ['M4', 'Kugelsternhaufen M4', 'NGC 6121 Skorpion', 'Kugelsternhaufen', 16.393, -26.526, 5.6, 36],
    ['M5', 'Kugelsternhaufen M5', 'NGC 5904 Schlange', 'Kugelsternhaufen', 15.31, 2.081, 5.6, 23],
    ['M6', 'Schmetterlingshaufen', 'Butterfly Cluster NGC 6405', 'Offener Sternhaufen', 17.668, -32.217, 4.2, 25],
    ['M7', 'Ptolemäus-Sternhaufen', 'Ptolemy Cluster NGC 6475', 'Offener Sternhaufen', 17.898, -34.793, 3.3, 80],
    ['M8', 'Lagunennebel', 'Lagoon Nebula NGC 6523', 'Emissionsnebel', 18.06, -24.387, 6.0, 90],
    ['M9', 'Kugelsternhaufen M9', 'NGC 6333 Schlangenträger', 'Kugelsternhaufen', 17.32, -18.516, 7.7, 12],
    ['M10', 'Kugelsternhaufen M10', 'NGC 6254 Schlangenträger', 'Kugelsternhaufen', 16.952, -4.1, 6.6, 20],
    ['M11', 'Wildentenhaufen', 'Wild Duck Cluster NGC 6705', 'Offener Sternhaufen', 18.851, -6.27, 6.3, 14],
    ['M12', 'Kugelsternhaufen M12', 'NGC 6218 Schlangenträger', 'Kugelsternhaufen', 16.787, -1.949, 6.7, 16],
    ['M13', 'Herkuleshaufen', 'Hercules Globular Cluster NGC 6205', 'Kugelsternhaufen', 16.695, 36.461, 5.8, 20],
    ['M14', 'Kugelsternhaufen M14', 'NGC 6402 Schlangenträger', 'Kugelsternhaufen', 17.627, -3.246, 7.6, 11],
    ['M15', 'Pegasus-Kugelsternhaufen', 'NGC 7078', 'Kugelsternhaufen', 21.5, 12.167, 6.2, 18],
    ['M16', 'Adlernebel', 'Eagle Nebula Säulen der Schöpfung NGC 6611', 'Emissionsnebel', 18.313, -13.783, 6.0, 35],
    ['M17', 'Omeganebel', 'Schwanennebel Swan Omega Nebula NGC 6618', 'Emissionsnebel', 18.346, -16.177, 6.0, 46],
    ['M18', 'Offener Sternhaufen M18', 'NGC 6613 Schütze', 'Offener Sternhaufen', 18.332, -17.133, 7.5, 9],
    ['M19', 'Kugelsternhaufen M19', 'NGC 6273 Schlangenträger', 'Kugelsternhaufen', 17.044, -26.268, 6.8, 17],
    ['M20', 'Trifidnebel', 'Trifid Nebula NGC 6514', 'Emissionsnebel', 18.04, -23.03, 6.3, 28],
    ['M21', 'Offener Sternhaufen M21', 'NGC 6531 Schütze', 'Offener Sternhaufen', 18.077, -22.5, 6.5, 13],
    ['M22', 'Sagittarius-Haufen', 'NGC 6656 Schütze', 'Kugelsternhaufen', 18.607, -23.905, 5.1, 32],
    ['M23', 'Offener Sternhaufen M23', 'NGC 6494 Schütze', 'Offener Sternhaufen', 17.948, -19.017, 6.9, 27],
    ['M24', 'Kleine Sagittarius-Wolke', 'Sagittarius Star Cloud', 'Sternwolke', 18.282, -18.517, 4.6, 90],
    ['M25', 'Offener Sternhaufen M25', 'IC 4725 Schütze', 'Offener Sternhaufen', 18.527, -19.25, 4.6, 32],
    ['M26', 'Offener Sternhaufen M26', 'NGC 6694 Schild', 'Offener Sternhaufen', 18.753, -9.4, 8.0, 15],
    ['M27', 'Hantelnebel', 'Dumbbell Nebula NGC 6853', 'Planetarischer Nebel', 19.993, 22.721, 7.5, 8],
    ['M28', 'Kugelsternhaufen M28', 'NGC 6626 Schütze', 'Kugelsternhaufen', 18.409, -24.87, 6.8, 11],
    ['M29', 'Kühlturmhaufen', 'Cooling Tower NGC 6913 Schwan', 'Offener Sternhaufen', 20.399, 38.523, 7.1, 7],
    ['M30', 'Kugelsternhaufen M30', 'NGC 7099 Steinbock', 'Kugelsternhaufen', 21.673, -23.18, 7.2, 12],
    ['M31', 'Andromedagalaxie', 'Andromeda Galaxy NGC 224', 'Galaxie', 0.712, 41.269, 3.4, 178],
    ['M32', 'Andromeda-Begleiter M32', 'NGC 221', 'Galaxie', 0.712, 40.865, 8.1, 8],
    ['M33', 'Dreiecksgalaxie', 'Triangulum Pinwheel NGC 598', 'Galaxie', 1.564, 30.66, 5.7, 73],
    ['M34', 'Offener Sternhaufen M34', 'NGC 1039 Perseus', 'Offener Sternhaufen', 2.701, 42.783, 5.5, 35],
    ['M35', 'Offener Sternhaufen M35', 'NGC 2168 Zwillinge', 'Offener Sternhaufen', 6.148, 24.333, 5.3, 28],
    ['M36', 'Offener Sternhaufen M36', 'NGC 1960 Fuhrmann', 'Offener Sternhaufen', 5.602, 34.133, 6.3, 12],
    ['M37', 'Offener Sternhaufen M37', 'NGC 2099 Fuhrmann', 'Offener Sternhaufen', 5.873, 32.55, 6.2, 24],
    ['M38', 'Offener Sternhaufen M38', 'NGC 1912 Fuhrmann', 'Offener Sternhaufen', 5.478, 35.85, 7.4, 21],
    ['M39', 'Offener Sternhaufen M39', 'NGC 7092 Schwan', 'Offener Sternhaufen', 21.537, 48.433, 4.6, 32],
    ['M40', 'Winnecke 4', 'Doppelstern Großer Bär', 'Doppelstern', 12.371, 58.083, 8.4, 1],
    ['M41', 'Kleiner Bienenkorb', 'NGC 2287 Großer Hund', 'Offener Sternhaufen', 6.767, -20.733, 4.5, 38],
    ['M42', 'Orionnebel', 'Great Orion Nebula NGC 1976', 'Emissionsnebel', 5.588, -5.391, 4.0, 85],
    ['M43', 'De Mairans Nebel', 'NGC 1982 Orion', 'Emissionsnebel', 5.592, -5.267, 9.0, 20],
    ['M44', 'Krippe (Praesepe)', 'Beehive Cluster NGC 2632 Krebs', 'Offener Sternhaufen', 8.673, 19.667, 3.7, 95],
    ['M45', 'Plejaden', 'Siebengestirn Pleiades Seven Sisters', 'Reflexionsnebel', 3.783, 24.117, 1.6, 110],
    ['M46', 'Offener Sternhaufen M46', 'NGC 2437 Achterdeck', 'Offener Sternhaufen', 7.697, -14.817, 6.1, 27],
    ['M47', 'Offener Sternhaufen M47', 'NGC 2422 Achterdeck', 'Offener Sternhaufen', 7.61, -14.5, 4.4, 30],
    ['M48', 'Offener Sternhaufen M48', 'NGC 2548 Wasserschlange', 'Offener Sternhaufen', 8.23, -5.8, 5.8, 54],
    ['M49', 'Elliptische Galaxie M49', 'NGC 4472 Jungfrau', 'Galaxie', 12.496, 8.0, 8.4, 10],
    ['M50', 'Herzhaufen M50', 'NGC 2323 Einhorn', 'Offener Sternhaufen', 7.053, -8.333, 5.9, 16],
    ['M51', 'Whirlpool-Galaxie', 'Strudelgalaxie Whirlpool Galaxy NGC 5194', 'Galaxie', 13.498, 47.195, 8.4, 11],
    ['M52', 'Offener Sternhaufen M52', 'NGC 7654 Kassiopeia', 'Offener Sternhaufen', 23.403, 61.583, 7.3, 13],
    ['M53', 'Kugelsternhaufen M53', 'NGC 5024 Haar der Berenike', 'Kugelsternhaufen', 13.215, 18.168, 7.6, 13],
    ['M54', 'Kugelsternhaufen M54', 'NGC 6715 Schütze', 'Kugelsternhaufen', 18.918, -30.479, 7.6, 12],
    ['M55', 'Kugelsternhaufen M55', 'NGC 6809 Schütze', 'Kugelsternhaufen', 19.667, -30.965, 6.3, 19],
    ['M56', 'Kugelsternhaufen M56', 'NGC 6779 Leier', 'Kugelsternhaufen', 19.277, 30.184, 8.3, 9],
    ['M57', 'Ringnebel', 'Ring Nebula NGC 6720 Leier', 'Planetarischer Nebel', 18.893, 33.029, 8.8, 2],
    ['M58', 'Spiralgalaxie M58', 'NGC 4579 Jungfrau', 'Galaxie', 12.629, 11.818, 9.7, 6],
    ['M59', 'Elliptische Galaxie M59', 'NGC 4621 Jungfrau', 'Galaxie', 12.7, 11.647, 9.6, 5],
    ['M60', 'Elliptische Galaxie M60', 'NGC 4649 Jungfrau', 'Galaxie', 12.728, 11.553, 8.8, 7],
    ['M61', 'Spiralgalaxie M61', 'NGC 4303 Jungfrau', 'Galaxie', 12.365, 4.474, 9.7, 7],
    ['M62', 'Kugelsternhaufen M62', 'NGC 6266 Schlangenträger', 'Kugelsternhaufen', 17.02, -30.113, 6.5, 15],
    ['M63', 'Sonnenblumengalaxie', 'Sunflower Galaxy NGC 5055', 'Galaxie', 13.264, 42.029, 8.6, 13],
    ['M64', 'Blackeye-Galaxie', 'Schwarzaugen-Galaxie Black Eye NGC 4826', 'Galaxie', 12.945, 21.683, 8.5, 10],
    ['M65', 'Leo-Triplett M65', 'NGC 3623 Löwe', 'Galaxie', 11.315, 13.092, 9.3, 10],
    ['M66', 'Leo-Triplett M66', 'NGC 3627 Löwe', 'Galaxie', 11.337, 12.991, 8.9, 9],
    ['M67', 'Königskobra-Haufen', 'King Cobra Cluster NGC 2682 Krebs', 'Offener Sternhaufen', 8.84, 11.817, 6.1, 30],
    ['M68', 'Kugelsternhaufen M68', 'NGC 4590 Wasserschlange', 'Kugelsternhaufen', 12.658, -26.744, 7.8, 11],
    ['M69', 'Kugelsternhaufen M69', 'NGC 6637 Schütze', 'Kugelsternhaufen', 18.523, -32.348, 7.6, 10],
    ['M70', 'Kugelsternhaufen M70', 'NGC 6681 Schütze', 'Kugelsternhaufen', 18.72, -32.292, 7.9, 8],
    ['M71', 'Kugelsternhaufen M71', 'NGC 6838 Pfeil', 'Kugelsternhaufen', 19.896, 18.779, 8.2, 7],
    ['M72', 'Kugelsternhaufen M72', 'NGC 6981 Wassermann', 'Kugelsternhaufen', 20.891, -12.537, 9.3, 7],
    ['M73', 'Asterismus M73', 'NGC 6994 Wassermann', 'Offener Sternhaufen', 20.983, -12.633, 9.0, 3],
    ['M74', 'Phantomgalaxie', 'Phantom Galaxy NGC 628 Fische', 'Galaxie', 1.612, 15.783, 9.4, 11],
    ['M75', 'Kugelsternhaufen M75', 'NGC 6864 Schütze', 'Kugelsternhaufen', 20.101, -21.921, 8.5, 7],
    ['M76', 'Kleiner Hantelnebel', 'Little Dumbbell Nebula NGC 650', 'Planetarischer Nebel', 1.706, 51.575, 10.1, 3],
    ['M77', 'Cetus-A-Galaxie', 'NGC 1068 Walfisch', 'Galaxie', 2.711, -0.013, 8.9, 7],
    ['M78', 'Reflexionsnebel M78', 'NGC 2068 Orion', 'Reflexionsnebel', 5.779, 0.008, 8.3, 8],
    ['M79', 'Kugelsternhaufen M79', 'NGC 1904 Hase', 'Kugelsternhaufen', 5.403, -24.524, 7.7, 10],
    ['M80', 'Kugelsternhaufen M80', 'NGC 6093 Skorpion', 'Kugelsternhaufen', 16.284, -22.976, 7.3, 10],
    ['M81', 'Bodes Galaxie', 'Bode Galaxy NGC 3031 Großer Bär', 'Galaxie', 9.926, 69.065, 6.9, 27],
    ['M82', 'Zigarrengalaxie', 'Cigar Galaxy NGC 3034 Großer Bär', 'Galaxie', 9.931, 69.68, 8.4, 11],
    ['M83', 'Südliche Feuerradgalaxie', 'Southern Pinwheel NGC 5236', 'Galaxie', 13.617, -29.866, 7.5, 13],
    ['M84', 'Markarians Kette M84', 'NGC 4374 Jungfrau', 'Galaxie', 12.418, 12.887, 9.1, 7],
    ['M85', 'Linsenförmige Galaxie M85', 'NGC 4382 Haar der Berenike', 'Galaxie', 12.423, 18.191, 9.1, 7],
    ['M86', 'Markarians Kette M86', 'NGC 4406 Jungfrau', 'Galaxie', 12.437, 12.946, 8.9, 9],
    ['M87', 'Virgo-A-Galaxie', 'M87 Schwarzes Loch NGC 4486', 'Galaxie', 12.514, 12.391, 8.6, 8],
    ['M88', 'Spiralgalaxie M88', 'NGC 4501 Haar der Berenike', 'Galaxie', 12.533, 14.42, 9.6, 7],
    ['M89', 'Elliptische Galaxie M89', 'NGC 4552 Jungfrau', 'Galaxie', 12.594, 12.556, 9.8, 5],
    ['M90', 'Spiralgalaxie M90', 'NGC 4569 Jungfrau', 'Galaxie', 12.614, 13.163, 9.5, 10],
    ['M91', 'Balkenspirale M91', 'NGC 4548 Haar der Berenike', 'Galaxie', 12.591, 14.496, 10.2, 5],
    ['M92', 'Kugelsternhaufen M92', 'NGC 6341 Herkules', 'Kugelsternhaufen', 17.285, 43.136, 6.4, 14],
    ['M93', 'Offener Sternhaufen M93', 'NGC 2447 Achterdeck', 'Offener Sternhaufen', 7.743, -23.867, 6.0, 22],
    ['M94', 'Katzenaugen-Galaxie', 'Croc Eye NGC 4736 Jagdhunde', 'Galaxie', 12.848, 41.12, 8.2, 11],
    ['M95', 'Balkenspirale M95', 'NGC 3351 Löwe', 'Galaxie', 10.733, 11.704, 9.7, 7],
    ['M96', 'Spiralgalaxie M96', 'NGC 3368 Löwe', 'Galaxie', 10.78, 11.82, 9.2, 8],
    ['M97', 'Eulennebel', 'Owl Nebula NGC 3587 Großer Bär', 'Planetarischer Nebel', 11.247, 55.019, 9.9, 3],
    ['M98', 'Spiralgalaxie M98', 'NGC 4192 Haar der Berenike', 'Galaxie', 12.23, 14.9, 10.1, 10],
    ['M99', 'Feuerrad-Galaxie M99', 'Coma Pinwheel NGC 4254', 'Galaxie', 12.314, 14.416, 9.9, 5],
    ['M100', 'Spiralgalaxie M100', 'NGC 4321 Haar der Berenike', 'Galaxie', 12.382, 15.822, 9.3, 7],
    ['M101', 'Feuerradgalaxie', 'Pinwheel Galaxy NGC 5457 Großer Bär', 'Galaxie', 14.053, 54.349, 7.9, 29],
    ['M102', 'Spindelgalaxie M102', 'Spindle Galaxy NGC 5866 Drache', 'Galaxie', 15.108, 55.763, 9.9, 5],
    ['M103', 'Offener Sternhaufen M103', 'NGC 581 Kassiopeia', 'Offener Sternhaufen', 1.554, 60.658, 7.4, 6],
    ['M104', 'Sombrerogalaxie', 'Sombrero Galaxy NGC 4594 Jungfrau', 'Galaxie', 12.667, -11.623, 8.0, 9],
    ['M105', 'Elliptische Galaxie M105', 'NGC 3379 Löwe', 'Galaxie', 10.797, 12.582, 9.3, 5],
    ['M106', 'Spiralgalaxie M106', 'NGC 4258 Jagdhunde', 'Galaxie', 12.316, 47.304, 8.4, 19],
    ['M107', 'Kugelsternhaufen M107', 'NGC 6171 Schlangenträger', 'Kugelsternhaufen', 16.542, -13.054, 7.9, 13],
    ['M108', 'Surfbrett-Galaxie', 'Surfboard Galaxy NGC 3556 Großer Bär', 'Galaxie', 11.192, 55.674, 10.0, 9],
    ['M109', 'Balkenspirale M109', 'NGC 3992 Großer Bär', 'Galaxie', 11.96, 53.375, 9.8, 8],
    ['M110', 'Andromeda-Begleiter M110', 'NGC 205', 'Galaxie', 0.673, 41.685, 8.5, 22],
  ];

  const DEEP_SKY = [
    ['NGC7000', 'Nordamerikanebel', 'North America Nebula Cygnus Schwan', 'Emissionsnebel', 20.988, 44.33, 4.0, 120],
    ['IC5070', 'Pelikannebel', 'Pelican Nebula Schwan Cygnus', 'Emissionsnebel', 20.848, 44.367, 8.0, 60],
    ['NGC6960', 'Sturmvogel (Westlicher Schleiernebel)', 'Witch Broom Western Veil Cygnus Loop', 'Supernova-Überrest', 20.761, 30.717, 7.0, 70],
    ['NGC6992', 'Knochenhand (Östlicher Schleiernebel)', 'Eastern Veil Cirrusnebel Cygnus Loop', 'Supernova-Überrest', 20.94, 31.717, 7.0, 60],
    ['NGC6888', 'Sichelnebel', 'Crescent Nebula Schwan Cygnus', 'Emissionsnebel', 20.201, 38.356, 7.4, 18],
    ['IC1396', 'Elefantenrüsselnebel', 'Elephant Trunk Nebula Kepheus Cepheus', 'Emissionsnebel', 21.652, 57.5, 3.5, 170],
    ['IC1805', 'Herznebel', 'Heart Nebula Kassiopeia Cassiopeia', 'Emissionsnebel', 2.545, 61.45, 6.5, 150],
    ['IC1848', 'Seelennebel', 'Soul Nebula Embryonebel Kassiopeia', 'Emissionsnebel', 2.855, 60.4, 6.5, 150],
    ['NGC2244', 'Rosettennebel', 'Rosette Nebula NGC 2237 Einhorn', 'Emissionsnebel', 6.532, 4.948, 4.8, 80],
    ['IC434', 'Pferdekopfnebel', 'Horsehead Nebula Barnard 33 Orion', 'Emissionsnebel', 5.683, -2.458, 7.3, 60],
    ['NGC2024', 'Flammennebel', 'Flame Nebula Orion', 'Emissionsnebel', 5.695, -1.85, 6.5, 30],
    ['NGC1499', 'Kaliforniennebel', 'California Nebula Perseus', 'Emissionsnebel', 4.054, 36.42, 6.0, 145],
    ['NGC281', 'Pacman-Nebel', 'Pacman Nebula Kassiopeia', 'Emissionsnebel', 0.881, 56.62, 7.4, 35],
    ['NGC7635', 'Blasennebel', 'Bubble Nebula Kassiopeia', 'Emissionsnebel', 23.345, 61.202, 10.0, 15],
    ['NGC7380', 'Zauberernebel', 'Wizard Nebula Kepheus', 'Emissionsnebel', 22.785, 58.13, 7.2, 25],
    ['IC405', 'Flammender-Stern-Nebel', 'Flaming Star Nebula Fuhrmann Auriga', 'Emissionsnebel', 5.271, 34.36, 6.0, 37],
    ['IC410', 'Kaulquappennebel', 'Tadpoles Nebula Fuhrmann Auriga', 'Emissionsnebel', 5.377, 33.42, 7.5, 40],
    ['NGC2264', 'Weihnachtsbaum- & Konusnebel', 'Cone Nebula Christmas Tree Einhorn', 'Emissionsnebel', 6.683, 9.895, 3.9, 40],
    ['NGC2359', 'Thors Helm', 'Thor Helmet Großer Hund', 'Emissionsnebel', 7.31, -13.21, 11.5, 10],
    ['IC5146', 'Kokonnebel', 'Cocoon Nebula Schwan', 'Emissionsnebel', 21.89, 47.267, 7.2, 12],
    ['IC1318', 'Schmetterlingsnebel (Sadr)', 'Gamma Cygni Sadr Region Schwan', 'Emissionsnebel', 20.371, 40.256, 5.0, 180],
    ['NGC7023', 'Irisnebel', 'Iris Nebula Kepheus', 'Reflexionsnebel', 21.028, 68.163, 6.8, 18],
    ['IC2177', 'Möwennebel', 'Seagull Nebula Einhorn', 'Emissionsnebel', 7.071, -10.45, 7.0, 120],
    ['IC443', 'Quallennebel', 'Jellyfish Nebula Zwillinge Gemini', 'Supernova-Überrest', 6.283, 22.517, 7.0, 50],
    ['NGC6820', 'Säulennebel im Fuchs', 'NGC 6823 Vulpecula', 'Emissionsnebel', 19.708, 23.18, 7.1, 40],
    ['Sh2-155', 'Höhlennebel', 'Cave Nebula Cepheus Kepheus', 'Emissionsnebel', 22.947, 62.617, 7.7, 50],
    ['Sh2-129', 'Fliegende-Fledermaus-Nebel', 'Flying Bat & Squid Ou4 Kepheus', 'Emissionsnebel', 21.196, 59.98, 7.0, 140],
    ['NGC7293', 'Helixnebel', 'Helix Nebula Wassermann', 'Planetarischer Nebel', 22.494, -20.837, 7.6, 25],
    ['NGC6543', 'Katzenaugennebel', 'Cat Eye Nebula Drache', 'Planetarischer Nebel', 17.976, 66.633, 8.1, 6],
    ['NGC2392', 'Eskimonebel', 'Eskimo Clown Face Nebula Zwillinge', 'Planetarischer Nebel', 7.486, 20.912, 9.2, 1],
    ['NGC6826', 'Blinkender Nebel', 'Blinking Planetary Schwan', 'Planetarischer Nebel', 19.747, 50.525, 8.8, 1],
    ['NGC7662', 'Blauer Schneeball', 'Blue Snowball Andromeda', 'Planetarischer Nebel', 23.431, 42.535, 8.3, 1],
    ['NGC869', 'Doppelsternhaufen h Persei', 'Double Cluster Perseus', 'Offener Sternhaufen', 2.317, 57.133, 3.7, 30],
    ['NGC884', 'Doppelsternhaufen χ Persei', 'Double Cluster Chi Persei', 'Offener Sternhaufen', 2.373, 57.117, 3.8, 30],
    ['NGC457', 'Eulenhaufen (ET-Haufen)', 'Owl Dragonfly Cluster Kassiopeia', 'Offener Sternhaufen', 1.326, 58.29, 6.4, 20],
    ['NGC7789', 'Carolines Rose', 'Caroline Rose Kassiopeia', 'Offener Sternhaufen', 23.957, 56.71, 6.7, 16],
    ['NGC253', 'Sculptor-Galaxie', 'Silberdollar-Galaxie Silver Coin', 'Galaxie', 0.792, -25.288, 7.1, 28],
    ['NGC891', 'Silbersplitter-Galaxie', 'Silver Sliver Edge-on Andromeda', 'Galaxie', 2.376, 42.349, 10.0, 14],
    ['NGC4565', 'Nadelgalaxie', 'Needle Galaxy Haar der Berenike', 'Galaxie', 12.606, 25.988, 9.6, 16],
    ['NGC6946', 'Feuerwerksgalaxie', 'Fireworks Galaxy Kepheus', 'Galaxie', 20.581, 60.154, 8.8, 12],
    ['NGC7331', 'Deer-Lick-Galaxie', 'Pegasus Galaxie', 'Galaxie', 22.618, 34.416, 9.5, 11],
    ['NGC3628', 'Hamburgergalaxie', 'Leo-Triplett Sara-Galaxie', 'Galaxie', 11.338, 13.589, 9.5, 15],
    ['NGC2403', 'Spiralgalaxie NGC 2403', 'Giraffe Camelopardalis', 'Galaxie', 7.614, 65.603, 8.5, 22],
    ['NGC4631', 'Walgalaxie', 'Whale Galaxy Jagdhunde', 'Galaxie', 12.702, 32.541, 9.2, 16],
    ['NGC4656', 'Hockeyschläger-Galaxie', 'Hockey Stick Crowbar Jagdhunde', 'Galaxie', 12.733, 32.17, 10.5, 15],
    ['NGC2903', 'Balkenspirale NGC 2903', 'Löwe Leo', 'Galaxie', 9.536, 21.501, 9.0, 13],
    ['NGC4244', 'Silbernadel-Galaxie', 'Silver Needle Jagdhunde', 'Galaxie', 12.292, 37.807, 10.4, 17],
    ['IC342', 'Verborgene Galaxie', 'Hidden Galaxy Giraffe', 'Galaxie', 3.78, 68.096, 8.4, 21],
    ['NGC1333', 'Reflexionsnebel NGC 1333', 'Perseus Molekülwolke', 'Reflexionsnebel', 3.487, 31.367, 5.6, 6],
    ['IC4592', 'Blauer Pferdekopfnebel', 'Blue Horsehead Skorpion', 'Reflexionsnebel', 16.2, -19.46, 4.0, 120],
    ['NGC1977', 'Running-Man-Nebel', 'Laufender Mann Orion', 'Reflexionsnebel', 5.592, -4.82, 7.0, 20],
    ['NGC2174', 'Affenkopfnebel', 'Monkey Head Nebula Orion', 'Emissionsnebel', 6.161, 20.49, 6.8, 40],
    ['NGC7538', 'Emissionsnebel NGC 7538', 'Kepheus Cepheus', 'Emissionsnebel', 23.229, 61.468, 7.0, 10],
    ['NGC6823', 'Sternhaufen NGC 6823', 'Fuchs Vulpecula', 'Offener Sternhaufen', 19.72, 23.3, 7.1, 12],
    ['NGC3372', 'Eta-Carinae-Nebel', 'Carina Nebula (Südhimmel)', 'Emissionsnebel', 10.751, -59.867, 1.0, 120],
    ['NGC5139', 'Omega Centauri', 'Kugelsternhaufen (Südhimmel)', 'Kugelsternhaufen', 13.446, -47.48, 3.7, 36],
  ];

  const POPULAR_IDS = [
    'M31', 'M42', 'M45', 'NGC7000', 'IC1805', 'NGC6960',
    'M51', 'M101', 'M81', 'M13', 'M27', 'M57', 'Jupiter', 'Moon',
  ];

  function toEntry([id, name, aliases, type, ra, dec, mag, size]) {
    return {
      id,
      name,
      aliases,
      type,
      ra,
      dec,
      mag,
      size,
      kind: 'dso',
      source: 'curated',
    };
  }

  const bodyNames = {
    Moon: ['Mond', 'Moon Luna Erdtrabant', 'Sonnensystem'],
    Mercury: ['Merkur', 'Mercury Planet', 'Planet'],
    Venus: ['Venus', 'Venus Planet Abendstern Morgenstern', 'Planet'],
    Mars: ['Mars', 'Mars Planet', 'Planet'],
    Jupiter: ['Jupiter', 'Jupiter Planet', 'Planet'],
    Saturn: ['Saturn', 'Saturn Planet', 'Planet'],
  };

  const curated = [
    ...Object.entries(bodyNames).map(([id, [name, aliases, type]]) => ({
      id,
      name,
      aliases,
      type,
      kind: 'body',
      source: 'ephemeris',
    })),
    ...MESSIER.map(toEntry),
    ...DEEP_SKY.map(toEntry),
  ];

  const byKey = new Map(curated.map((item) => [item.id.toLowerCase(), item]));
  const sources = [];

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function compactId(text) {
    return normalize(text).replace(/\s+/g, '');
  }

  function scoreMatch(item, query, compact) {
    const idCompact = compactId(item.id);
    if (idCompact === compact) return 100;
    if (idCompact.startsWith(compact)) return 85;
    const name = normalize(item.name);
    if (name === query) return 90;
    if (name.startsWith(query)) return 75;
    const aliases = normalize(item.aliases);
    if (aliases.includes(compact) || name.includes(query)) return 65;
    if (aliases.includes(query) || normalize(item.type).includes(query)) return 45;
    return 0;
  }

  function searchLocal(query, limit = 16) {
    const q = normalize(query);
    if (!q) return popular().slice(0, limit);
    const compact = q.replace(/\s+/g, '');
    const hits = [];
    for (const item of curated) {
      const s = scoreMatch(item, q, compact);
      if (s > 0) hits.push({ item, score: s });
    }
    hits.sort((a, b) => b.score - a.score || (a.item.mag ?? 99) - (b.item.mag ?? 99));
    return hits.slice(0, limit).map((h) => h.item);
  }

  function registerSource(source) {
    if (!source?.id || typeof source.search !== 'function') throw TypeError('Invalid catalog source');
    const idx = sources.findIndex((s) => s.id === source.id);
    if (idx >= 0) sources[idx] = source;
    else sources.push(source);
  }

  async function search(query, { limit = 16, includeRemote = true } = {}) {
    const local = searchLocal(query, limit);
    if (!includeRemote || !sources.length || !normalize(query)) return local;
    const merged = new Map(local.map((item) => [item.id.toLowerCase(), item]));
    const extra = await Promise.all(
      sources.map((src) =>
        Promise.resolve()
          .then(() => src.search(query, { limit }))
          .then((list) => ({ srcId: src.id, list }))
          .catch(() => ({ srcId: src.id, list: [] })),
      ),
    );
    for (const { srcId, list } of extra) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item?.id || !item?.name) continue;
        const key = item.id.toLowerCase();
        if (!merged.has(key)) merged.set(key, { ...item, source: item.source || srcId });
      }
    }
    return [...merged.values()].slice(0, limit);
  }

  function byId(id) {
    if (!id) return null;
    return byKey.get(compactId(id)) || null;
  }

  function popular() {
    return POPULAR_IDS.map((id) => byId(id)).filter(Boolean);
  }

  // Parse manual J2000 coordinates:
  // Examples: "05:35:17 -05:23:28", "5h 35m 17s, -5° 23' 28\"", "5.588, -5.391"
  function parseCoordinates(raInput, decInput) {
    const parsePart = (raw, isRa) => {
      const s = String(raw || '').trim();
      if (!s) return NaN;
      const degMarked = /[°d]/i.test(s);
      const hourMarked = /h/i.test(s);
      const sign = s.startsWith('-') ? -1 : 1;
      const nums = s
        .replace(/^[+-]/, '')
        .split(/[:hms°'"\s]+/i)
        .filter(Boolean)
        .map(Number);
      if (!nums.length || nums.some((n) => !Number.isFinite(n))) return NaN;
      let val;
      if (nums.length === 1) val = nums[0];
      else if (nums.length === 2) val = nums[0] + nums[1] / 60;
      else if (nums.length === 3) val = nums[0] + nums[1] / 60 + nums[2] / 3600;
      else return NaN;
      val *= sign;
      if (isRa) {
        if (degMarked && !hourMarked) val /= 15;
        if (val < 0 || val >= 24) return NaN;
      } else {
        if (val < -90 || val > 90) return NaN;
      }
      return val;
    };
    let raStr = raInput;
    let decStr = decInput;
    if (decStr === undefined && typeof raInput === 'string') {
      const parts = raInput.split(/[,;/]+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length !== 2) return null;
      [raStr, decStr] = parts;
    }
    const ra = parsePart(raStr, true);
    const dec = parsePart(decStr, false);
    if (!Number.isFinite(ra) || !Number.isFinite(dec)) return null;
    return { ra, dec };
  }

  function formatRa(raHours) {
    const totalSec = Math.round(((raHours % 24 + 24) % 24) * 3600);
    const h = Math.floor(totalSec / 3600) % 24;
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }

  function formatDec(decDeg) {
    const sign = decDeg < 0 ? '−' : '+';
    const totalSec = Math.round(Math.abs(decDeg) * 3600);
    const d = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${sign}${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}′ ${String(s).padStart(2, '0')}″`;
  }

  function all() {
    return curated.slice();
  }

  const RADIANT_MAP = {
    Quadrantid: [230, 49],
    Lyrid: [271, 34],
    'Eta-Aquarid': [338, -1],
    'Delta-Aquarid': [340, -16],
    Perseid: [48, 58],
    Orionid: [95, 16],
    'S Taurid': [52, 15],
    'N Taurid': [58, 22],
    Leonid: [152, 22],
    Geminid: [112, 33],
    Ursid: [217, 76],
  };

  function fromEventRow(row, title) {
    const e = row?.e;
    if (!e || ['satellite', 'iss', 'spaceflight', 'solar', 'transit'].includes(e.kind)) return null;
    if (['meteor', 'trail'].includes(e.kind)) {
      const rad = e.radiant || RADIANT_MAP[e.target];
      if (!rad) return null;
      return {
        id: e.id,
        name: title || e.target,
        type: 'Meteor-Radiant',
        kind: 'dso',
        ra: rad[0] / 15,
        dec: rad[1],
        source: 'calendar',
      };
    }
    if (['minor', 'asteroid', 'comet'].includes(e.kind)) {
      const samples = e.samples;
      if (!samples?.length) return null;
      const at = row.peak?.at || row.at || Date.parse(e.at);
      let raDeg = samples[0][1];
      let decDeg = samples[0][2];
      const idx = samples.findIndex((b) => b[0] >= at);
      if (idx > 0) {
        const a = samples[idx - 1];
        const b = samples[idx];
        const dt = b[0] - a[0];
        if (dt > 0 && dt <= 6 * 3600000) {
          const f = (at - a[0]) / dt;
          let dRa = b[1] - a[1];
          if (dRa > 180) dRa -= 360;
          if (dRa < -180) dRa += 360;
          raDeg = (a[1] + dRa * f + 360) % 360;
          decDeg = a[2] + (b[2] - a[2]) * f;
        }
      }
      return {
        id: e.id,
        name: title || e.target,
        type: e.kind === 'comet' ? 'Komet' : 'Asteroid / Kleinplanet',
        kind: 'dso',
        ra: raDeg / 15,
        dec: decDeg,
        source: 'calendar',
      };
    }
    if (e.star?.ra != null && e.star?.dec != null) {
      return {
        id: e.id,
        name: title || e.target,
        type: 'Stern / Objekt',
        kind: 'dso',
        ra: e.star.ra / 15,
        dec: e.star.dec,
        source: 'calendar',
      };
    }
    if (e.other === 'Pleiades') return byId('M45');
    if (e.other === 'M44') return byId('M44');
    return byId(e.target);
  }

  return {
    all,
    byId,
    popular,
    searchLocal,
    search,
    registerSource,
    parseCoordinates,
    formatRa,
    formatDec,
    fromEventRow,
  };
})();

if (typeof module !== 'undefined') module.exports = globalThis.AstroCatalog;
