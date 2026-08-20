window.Astro = (function () {
  function jd(ms) { return ms / 86400000 + 2440587.5; }
  function norm(d) { d = d % 360; return d < 0 ? d + 360 : d; }

  function gmst(jdVal) {
    var T = (jdVal - 2451545.0) / 36525.0;
    return norm(280.46061837 + 360.98564736629 * (jdVal - 2451545.0) + 0.000387933 * T * T - (T * T * T) / 38710000);
  }
  function lst(jdVal, lonDeg) { return norm(gmst(jdVal) + lonDeg); }

  function eqToHoriz(ra, dec, lat, lon, timeMs) {
    var jdVal = jd(timeMs);
    var ha = ((lst(jdVal, lon) - ra) * Math.PI) / 180;
    var decR = (dec * Math.PI) / 180, latR = (lat * Math.PI) / 180;
    var sinAlt = Math.sin(decR) * Math.sin(latR) + Math.cos(decR) * Math.cos(latR) * Math.cos(ha);
    var alt = (Math.asin(Math.min(1, Math.max(-1, sinAlt))) * 180) / Math.PI;
    var cosAz = (Math.sin(decR) - Math.sin((alt * Math.PI) / 180) * Math.sin(latR)) / (Math.cos((alt * Math.PI) / 180) * Math.cos(latR) + 1e-12);
    cosAz = Math.min(1, Math.max(-1, cosAz));
    var az = (Math.acos(cosAz) * 180) / Math.PI;
    if (Math.sin(ha) > 0) az = 360 - az;
    return { alt: alt, az: az };
  }

  function project(horiz, deviceAz, devicePitch, w, h, fov) {
    var dAz = horiz.az - deviceAz;
    while (dAz > 180) dAz -= 360;
    while (dAz < -180) dAz += 360;
    var dAlt = horiz.alt - devicePitch;
    var x = w / 2 + (dAz / fov) * w;
    var y = h / 2 - (dAlt / (fov * (h / w))) * h;
    if (x < -80 || x > w + 80 || y < -80 || y > h + 80) return null;
    return { x: x, y: y };
  }

  function moon(timeMs) {
    var jdVal = jd(timeMs);
    var T = (jdVal - 2451545.0) / 36525.0;
    var Lp = norm(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T);
    var D = norm(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T);
    var M = norm(357.5291092 + 35999.0502909 * T);
    var Mp = norm(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T);
    var F = norm(93.272095 + 483202.0175233 * T - 0.0036539 * T * T);
    var Dr = (D * Math.PI) / 180, Mr = (M * Math.PI) / 180, Mpr = (Mp * Math.PI) / 180, Fr = (F * Math.PI) / 180;
    var E = 1 - 0.002516 * T, E2 = E * E;
    var sumL = 6288774 * Math.sin(Mpr) + 1274027 * Math.sin(2 * Dr - Mpr) + 658314 * Math.sin(2 * Dr) +
      213618 * Math.sin(2 * Mpr) - 185116 * Math.sin(Mr) * E - 114332 * Math.sin(2 * Fr) +
      58793 * Math.sin(2 * Dr - 2 * Mpr) + 57066 * Math.sin(2 * Dr - Mr - Mpr) * E +
      53322 * Math.sin(2 * Dr + Mpr) + 45758 * Math.sin(2 * Dr - Mr) * E -
      40923 * Math.sin(Mpr - Mr) * E - 34720 * Math.sin(Dr) - 30383 * Math.sin(Mpr + Mr) * E +
      15327 * Math.sin(2 * Dr - 2 * Fr) + 10980 * Math.sin(Mpr - 2 * Fr) + 10675 * Math.sin(4 * Dr - Mpr);
    var lon = norm(Lp + sumL / 1e6);
    var sumB = 5128122 * Math.sin(Fr) + 280602 * Math.sin(Mpr + Fr) + 277693 * Math.sin(Mpr - Fr) +
      173238 * Math.sin(2 * Dr - Fr) + 55413 * Math.sin(2 * Dr + Fr - Mpr) + 46271 * Math.sin(2 * Dr - Fr - Mpr) +
      32573 * Math.sin(2 * Dr + Fr) + 17198 * Math.sin(2 * Mpr + Fr);
    var lat = sumB / 1e6;
    var sumR = -20905355 * Math.cos(Mpr) - 3699111 * Math.cos(2 * Dr - Mpr) - 2955968 * Math.cos(2 * Dr) -
      569925 * Math.cos(2 * Mpr) + 48888 * Math.cos(Mr) * E;
    var distKm = 385000.56 + sumR / 1000;
    var eps = ((23.439291 - 0.013004 * T) * Math.PI) / 180;
    var lonR = (lon * Math.PI) / 180, latR = (lat * Math.PI) / 180;
    var x = Math.cos(lonR) * Math.cos(latR), y = Math.sin(lonR) * Math.cos(latR), z = Math.sin(latR);
    var ye = y * Math.cos(eps) - z * Math.sin(eps), ze = y * Math.sin(eps) + z * Math.cos(eps);
    var ra = norm((Math.atan2(ye, x) * 180) / Math.PI);
    var dec = (Math.asin(Math.min(1, Math.max(-1, ze))) * 180) / Math.PI;
    var sunL = norm(280.46646 + 36000.76983 * T);
    var elong = Math.abs(norm(lon - sunL)); if (elong > 180) elong = 360 - elong;
    var illum = (1 + Math.cos((elong * Math.PI) / 180)) / 2;
    return { name: 'Moon', nameFa: 'ماه', ra: ra, dec: dec, phase: elong, illum: illum, distKm: distKm };
  }

  function planets(timeMs) {
    var jdVal = jd(timeMs), d = jdVal - 2451545.0;
    var earthL = ((100.46 + 0.985647 * d) * Math.PI) / 180;
    var list = [
      { name: 'Mercury', nameFa: 'عطارد', a: 0.387, e: 0.206, L0: 252.25, n: 4.0923, varpi: 77.46, color: '#b0b0b0' },
      { name: 'Venus', nameFa: 'زهره', a: 0.723, e: 0.007, L0: 181.98, n: 1.6021, varpi: 131.6, color: '#ffe082' },
      { name: 'Mars', nameFa: 'مریخ', a: 1.524, e: 0.093, L0: 355.43, n: 0.524, varpi: 336.06, color: '#ff6b4a' },
      { name: 'Jupiter', nameFa: 'مشتری', a: 5.203, e: 0.048, L0: 34.4, n: 0.0831, varpi: 14.33, color: '#ffcc80' },
      { name: 'Saturn', nameFa: 'زحل', a: 9.537, e: 0.054, L0: 50.08, n: 0.0334, varpi: 93.06, color: '#ffe0b2' },
      { name: 'Uranus', nameFa: 'اورانوس', a: 19.19, e: 0.047, L0: 314.05, n: 0.0117, varpi: 173.01, color: '#80deea' },
      { name: 'Neptune', nameFa: 'نپتون', a: 30.07, e: 0.009, L0: 304.35, n: 0.006, varpi: 48.12, color: '#4fc3f7' }
    ];
    return list.map(function (el) {
      var M = ((((el.L0 + el.n * d - el.varpi) % 360) + 360) % 360) * (Math.PI / 180);
      var Ean = M + el.e * Math.sin(M);
      var xv = el.a * (Math.cos(Ean) - el.e);
      var yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(Ean);
      var r = Math.sqrt(xv * xv + yv * yv), v = Math.atan2(yv, xv);
      var varpi = (el.varpi * Math.PI) / 180;
      var xh = r * Math.cos(v + varpi), yh = r * Math.sin(v + varpi);
      var xg = xh - Math.cos(earthL), yg = yh - Math.sin(earthL);
      var eps = 23.4397 * (Math.PI / 180);
      var ye = yg * Math.cos(eps), ze = yg * Math.sin(eps);
      var ra = norm((Math.atan2(ye, xg) * 180) / Math.PI);
      var dec = (Math.asin(Math.min(1, Math.max(-1, ze / Math.sqrt(xg * xg + ye * ye + ze * ze)))) * 180) / Math.PI;
      return { name: el.name, nameFa: el.nameFa, ra: ra, dec: dec, color: el.color };
    });
  }

  return { eqToHoriz: eqToHoriz, project: project, moon: moon, planets: planets, jd: jd };
})();
