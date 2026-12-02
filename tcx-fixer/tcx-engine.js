/**
 * TCX Strava Sync Fixer & GPS Route Smoother Engine
 * Core processing logic adapted for browser and Node.js environments.
 * Repairs smartwatch TCX files where GPS buffer lag/irregular sampling
 * causes Strava to miscalculate moving time and pace, removes lateral GPS
 * teleport spikes, and smooths noisy/zig-zag GPS tracks using Gaussian,
 * Savitzky-Golay, or Boxcar filtering.
 */

(function (global) {
    'use strict';

    const SMOOTH_PRESETS = {
        light:  { method: 'gaussian', window: 7,  passes: 1 },
        medium: { method: 'gaussian', window: 9,  passes: 2 },
        strong: { method: 'gaussian', window: 13, passes: 3 }
    };

    function haversine(lat1, lon1, lat2, lon2) {
        const R = 6371000; // meters
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    function formatOffsetDate(date, offsetStr) {
        if (!offsetStr || offsetStr === 'Z') {
            return date.toISOString();
        }
        const match = /([+-])(\d{2}):(\d{2})/.exec(offsetStr);
        if (!match) return date.toISOString();

        const sign = match[1] === '+' ? 1 : -1;
        const hours = parseInt(match[2], 10);
        const mins = parseInt(match[3], 10);
        const totalOffsetMs = sign * (hours * 60 + mins) * 60 * 1000;

        const localTime = new Date(date.getTime() + totalOffsetMs);
        const y = localTime.getUTCFullYear();
        const m = String(localTime.getUTCMonth() + 1).padStart(2, '0');
        const d = String(localTime.getUTCDate()).padStart(2, '0');
        const hh = String(localTime.getUTCHours()).padStart(2, '0');
        const mm = String(localTime.getUTCMinutes()).padStart(2, '0');
        const ss = String(localTime.getUTCSeconds()).padStart(2, '0');
        const ms = String(localTime.getUTCMilliseconds()).padStart(3, '0');

        return `${y}-${m}-${d}T${hh}:${mm}:${ss}.${ms}${offsetStr}`;
    }

    function bearingDegrees(lat1, lon1, lat2, lon2) {
        const phi1 = lat1 * Math.PI / 180;
        const phi2 = lat2 * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const y = Math.sin(dLon) * Math.cos(phi2);
        const x = Math.cos(phi1) * Math.sin(phi2) -
                  Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
        return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    /**
     * Remove lateral GPS teleport spikes (outliers) without disturbing
     * collinear catch-up bursts along the actual running route.
     */
    function removeGpsSpikes(points, maxSpeedMs = 10) {
        if (!maxSpeedMs || maxSpeedMs <= 0 || points.length < 3) {
            return { points: points.map(p => ({ ...p })), spikesRemoved: 0 };
        }

        const cleaned = points.map(p => ({ ...p }));
        let spikesRemoved = 0;

        for (let i = 1; i < cleaned.length - 1; i++) {
            const prev = cleaned[i - 1];
            const curr = cleaned[i];
            const next = cleaned[i + 1];

            const dt1 = (curr.time - prev.time) / 1000;
            const dt2 = (next.time - curr.time) / 1000;
            const dtTotal = (next.time - prev.time) / 1000;
            if (dt1 <= 0 || dt2 <= 0 || dtTotal <= 0) continue;

            const d1 = haversine(prev.lat, prev.lon, curr.lat, curr.lon);
            const d2 = haversine(curr.lat, curr.lon, next.lat, next.lon);
            const dDirect = haversine(prev.lat, prev.lon, next.lat, next.lon);

            const spd1 = d1 / dt1;
            const spd2 = d2 / dt2;
            const spdDirect = dDirect / dtTotal;

            // A true GPS spike jumps away and back: high speed to/from curr, normal direct speed,
            // and significant detour compared to the direct path between prev and next.
            const detour = (d1 + d2) - dDirect;
            const isSpike = (spd1 > maxSpeedMs || spd2 > maxSpeedMs) &&
                            spdDirect <= maxSpeedMs &&
                            detour > 15;

            if (isSpike) {
                const ratio = dt1 / dtTotal;
                curr.lat = prev.lat + (next.lat - prev.lat) * ratio;
                curr.lon = prev.lon + (next.lon - prev.lon) * ratio;
                if (prev.alt !== null && next.alt !== null) {
                    curr.alt = prev.alt + (next.alt - prev.alt) * ratio;
                }
                spikesRemoved++;
            }
        }

        return { points: cleaned, spikesRemoved };
    }

    function buildGaussianWeights(windowSecs) {
        const half = Math.floor(windowSecs / 2);
        const sigma = Math.max(1.0, windowSecs / 4);
        const weights = [];
        for (let k = -half; k <= half; k++) {
            weights.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
        }
        return weights;
    }

    function buildSavitzkyGolayWeights(windowSecs) {
        const m = Math.floor(windowSecs / 2);
        // Cubic/Quadratic (degree 2/3) Savitzky-Golay filter weights at center point
        const coeffs = [];
        let sum = 0;
        for (let k = -m; k <= m; k++) {
            const c = 3 * m * m + 3 * m - 1 - 5 * k * k;
            coeffs.push(c);
            sum += c;
        }
        return coeffs.map(c => c / sum);
    }

    function smoothSegment(segment, method, windowSecs, passes) {
        if (segment.length < 3 || method === 'none') {
            return segment.map(p => ({ ...p }));
        }

        const half = Math.floor(windowSecs / 2);
        const gaussWeights = method === 'gaussian' ? buildGaussianWeights(windowSecs) : null;
        const sgWeights = method === 'sg' ? buildSavitzkyGolayWeights(windowSecs) : null;

        let current = segment.map(p => ({ ...p }));

        for (let pass = 0; pass < passes; pass++) {
            const next = current.map((pt, i) => {
                // Keep segment endpoints anchored so route doesn't shrink at starts/stops
                if (i === 0 || i === current.length - 1) {
                    return { ...pt };
                }

                if (method === 'sg' && i >= half && i < current.length - half) {
                    let sumLat = 0, sumLon = 0, sumAlt = 0, sumDist = 0;
                    let hasAlt = true, hasDist = true;
                    for (let k = -half; k <= half; k++) {
                        const p = current[i + k];
                        const w = sgWeights[k + half];
                        sumLat += p.lat * w;
                        sumLon += p.lon * w;
                        if (p.alt !== null) sumAlt += p.alt * w; else hasAlt = false;
                        if (p.dist !== null) sumDist += p.dist * w; else hasDist = false;
                    }
                    return {
                        ...pt,
                        lat: sumLat,
                        lon: sumLon,
                        alt: hasAlt ? sumAlt : pt.alt,
                        dist: hasDist ? sumDist : pt.dist
                    };
                }

                // Gaussian (also used as edge fallback for Savitzky-Golay) or Boxcar
                const startW = Math.max(0, i - half);
                const endW = Math.min(current.length - 1, i + half);
                let sumLat = 0, sumLon = 0, sumAlt = 0, sumDist = 0;
                let weightSum = 0, altWeightSum = 0, distWeightSum = 0;

                for (let j = startW; j <= endW; j++) {
                    const w = (method === 'gaussian' || method === 'sg')
                        ? (gaussWeights ? gaussWeights[j - i + half] : Math.exp(-((j - i) ** 2) / (2 * Math.max(1, windowSecs / 4) ** 2)))
                        : 1;
                    const p = current[j];
                    sumLat += p.lat * w;
                    sumLon += p.lon * w;
                    weightSum += w;
                    if (p.alt !== null) { sumAlt += p.alt * w; altWeightSum += w; }
                    if (p.dist !== null) { sumDist += p.dist * w; distWeightSum += w; }
                }

                return {
                    ...pt,
                    lat: sumLat / weightSum,
                    lon: sumLon / weightSum,
                    alt: altWeightSum > 0 ? sumAlt / altWeightSum : pt.alt,
                    dist: distWeightSum > 0 ? sumDist / distWeightSum : pt.dist
                };
            });

            current = next;
        }

        return current;
    }

    function calcStats(points, movingThreshold = 0.8) {
        if (!points || points.length === 0) return null;
        const startTime = points[0].time;
        const endTime = points[points.length - 1].time;
        const totalSecs = Math.max(0, (endTime - startTime) / 1000);

        let movingSecs = 0;
        let gpsDist = 0;
        let maxSpeedMs = 0;
        let totalHeadingChange = 0;
        let headingSamples = 0;
        let prevBearing = null;

        for (let i = 1; i < points.length; i++) {
            const dt = (points[i].time - points[i - 1].time) / 1000;
            if (dt <= 0) continue;
            const dGps = haversine(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
            gpsDist += dGps;
            const spd = dGps / dt;
            if (spd > maxSpeedMs) maxSpeedMs = spd;
            if (spd > movingThreshold) {
                movingSecs += dt;
            }
            if (dGps > 0.5) {
                const b = bearingDegrees(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
                if (prevBearing !== null) {
                    let diff = Math.abs(b - prevBearing);
                    if (diff > 180) diff = 360 - diff;
                    totalHeadingChange += diff;
                    headingSamples++;
                }
                prevBearing = b;
            }
        }

        const recordedDist = (points[points.length - 1].dist !== null && points[points.length - 1].dist !== undefined)
            ? points[points.length - 1].dist
            : gpsDist;

        const avgPaceSec = recordedDist > 0 && movingSecs > 0 ? (movingSecs / recordedDist) * 1000 : 0;
        const pMin = Math.floor(avgPaceSec / 60);
        const pSec = Math.floor(avgPaceSec % 60);

        const avgSpeedKmh = movingSecs > 0 ? (recordedDist / 1000) / (movingSecs / 3600) : 0;

        return {
            totalSecs,
            totalTimeFormatted: `${Math.floor(totalSecs / 60)}:${Math.floor(totalSecs % 60).toString().padStart(2, '0')}`,
            movingSecs,
            movingTimeFormatted: `${Math.floor(movingSecs / 60)}:${Math.floor(movingSecs % 60).toString().padStart(2, '0')}`,
            recordedDistMeters: recordedDist,
            recordedDistKm: (recordedDist / 1000).toFixed(2),
            gpsDistMeters: gpsDist,
            gpsDistKm: (gpsDist / 1000).toFixed(2),
            paceSec: avgPaceSec,
            paceFormatted: avgPaceSec > 0 ? `${pMin}:${pSec.toString().padStart(2, '0')}/km` : '--:--/km',
            avgSpeedKmh: avgSpeedKmh.toFixed(2),
            maxSpeedKmh: (maxSpeedMs * 3.6).toFixed(1),
            avgHeadingJitter: headingSamples > 0 ? (totalHeadingChange / headingSamples) : 0,
            pointCount: points.length
        };
    }

    function parseTcx(xmlString) {
        // Detect timezone offset from first timestamp
        const tzMatch = /<Time>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?([+-]\d{2}:\d{2}|Z)<\/Time>/.exec(xmlString);
        const timeOffset = tzMatch ? tzMatch[1] : 'Z';

        // Parse all trackpoints using regex (clean & handles large XML without DOM overhead)
        const tpRegex = /<Trackpoint>([\s\S]*?)<\/Trackpoint>/g;
        const points = [];
        let match;

        while ((match = tpRegex.exec(xmlString)) !== null) {
            const block = match[1];
            const timeMatch = /<Time>(.*?)<\/Time>/.exec(block);
            const distMatch = /<DistanceMeters>(.*?)<\/DistanceMeters>/.exec(block);
            const latMatch = /<LatitudeDegrees>(.*?)<\/LatitudeDegrees>/.exec(block);
            const lonMatch = /<LongitudeDegrees>(.*?)<\/LongitudeDegrees>/.exec(block);
            const altMatch = /<AltitudeMeters>(.*?)<\/AltitudeMeters>/.exec(block);
            const hrMatch = /<HeartRateBpm>\s*<Value>(.*?)<\/Value>/.exec(block);
            const cadMatch = /<Cadence>(.*?)<\/Cadence>/.exec(block);

            if (!timeMatch || !latMatch || !lonMatch) continue;

            points.push({
                time: new Date(timeMatch[1]),
                dist: distMatch ? parseFloat(distMatch[1]) : null,
                lat: parseFloat(latMatch[1]),
                lon: parseFloat(lonMatch[1]),
                alt: altMatch ? parseFloat(altMatch[1]) : null,
                hr: hrMatch ? parseInt(hrMatch[1], 10) : null,
                cadence: cadMatch ? parseInt(cadMatch[1], 10) : null
            });
        }

        return {
            points,
            timeOffset
        };
    }

    function normalizeOptions(userOptions = {}) {
        const smoothLevel = (userOptions.smoothLevel && SMOOTH_PRESETS[userOptions.smoothLevel])
            ? userOptions.smoothLevel
            : 'medium';
        const preset = SMOOTH_PRESETS[smoothLevel];

        const validMethods = ['gaussian', 'sg', 'boxcar', 'none'];
        const gpsSmooth = (userOptions.gpsSmooth && validMethods.includes(userOptions.gpsSmooth))
            ? userOptions.gpsSmooth
            : preset.method;

        let windowSecs = userOptions.window !== undefined && userOptions.window !== null
            ? parseInt(userOptions.window, 10)
            : (gpsSmooth === 'sg' ? 11 : preset.window);
        if (isNaN(windowSecs) || windowSecs < 3) windowSecs = 3;
        if (windowSecs % 2 === 0) windowSecs += 1;

        let passes = userOptions.passes !== undefined && userOptions.passes !== null
            ? parseInt(userOptions.passes, 10)
            : preset.passes;
        if (isNaN(passes) || passes < 1) passes = 1;

        let maxSpeed = userOptions.maxSpeed !== undefined && userOptions.maxSpeed !== null
            ? parseFloat(userOptions.maxSpeed)
            : 10;
        if (isNaN(maxSpeed) || maxSpeed < 0) maxSpeed = 10;

        let minStopDuration = userOptions.minStopDuration !== undefined && userOptions.minStopDuration !== null
            ? parseInt(userOptions.minStopDuration, 10)
            : 15;
        if (isNaN(minStopDuration) || minStopDuration < 1) minStopDuration = 15;

        let movingThreshold = userOptions.movingThreshold !== undefined && userOptions.movingThreshold !== null
            ? parseFloat(userOptions.movingThreshold)
            : 0.8;
        if (isNaN(movingThreshold) || movingThreshold <= 0) movingThreshold = 0.8;

        return {
            smoothLevel,
            gpsSmooth,
            window: windowSecs,
            passes,
            maxSpeed,
            minStopDuration,
            movingThreshold
        };
    }

    function processTcx(xmlString, userOptions = {}) {
        const options = normalizeOptions(userOptions);

        const { points, timeOffset } = parseTcx(xmlString);

        if (!points || points.length < 2) {
            throw new Error('ไฟล์ TCX มีจุดพิกัดไม่เพียงพอ (ต้องการอย่างน้อย 2 จุด)');
        }

        const origStats = calcStats(points, options.movingThreshold);

        // Count gaps > 2s
        let gapCount = 0;
        let totalGapSecs = 0;
        for (let i = 1; i < points.length; i++) {
            const dt = (points[i].time - points[i - 1].time) / 1000;
            if (dt > 2) {
                gapCount++;
                totalGapSecs += dt;
            }
        }

        // Step 1: Remove lateral GPS teleport spikes before resampling
        const { points: cleanedPoints, spikesRemoved } = removeGpsSpikes(points, options.maxSpeed);

        // Identify genuine stops in cleaned points (gap >= minStopDuration with dd < 5m)
        const genuineStops = [];
        for (let i = 1; i < cleanedPoints.length; i++) {
            const dt = (cleanedPoints[i].time - cleanedPoints[i - 1].time) / 1000;
            const dd = (cleanedPoints[i].dist || 0) - (cleanedPoints[i - 1].dist || 0);
            if (dt >= options.minStopDuration && dd < 5) {
                genuineStops.push({
                    fromMs: cleanedPoints[i - 1].time.getTime(),
                    toMs: cleanedPoints[i].time.getTime(),
                    duration: dt,
                    lat: cleanedPoints[i - 1].lat,
                    lon: cleanedPoints[i - 1].lon
                });
            }
        }

        // Step 2: Resample points to uniform 1-second grid
        const startTimeMs = cleanedPoints[0].time.getTime();
        const endTimeMs = cleanedPoints[cleanedPoints.length - 1].time.getTime();
        const totalSeconds = Math.round((endTimeMs - startTimeMs) / 1000);

        const resampled = [];
        let origIdx = 0;

        for (let s = 0; s <= totalSeconds; s++) {
            const targetTime = startTimeMs + s * 1000;
            while (origIdx < cleanedPoints.length - 1 && cleanedPoints[origIdx + 1].time.getTime() <= targetTime) {
                origIdx++;
            }

            if (origIdx >= cleanedPoints.length - 1) {
                const last = cleanedPoints[cleanedPoints.length - 1];
                resampled.push({
                    time: new Date(targetTime),
                    lat: last.lat,
                    lon: last.lon,
                    alt: last.alt,
                    dist: last.dist,
                    hr: last.hr,
                    cadence: last.cadence
                });
            } else {
                const p1 = cleanedPoints[origIdx];
                const p2 = cleanedPoints[origIdx + 1];
                const t1 = p1.time.getTime();
                const t2 = p2.time.getTime();
                const ratio = t2 > t1 ? (targetTime - t1) / (t2 - t1) : 0;

                resampled.push({
                    time: new Date(targetTime),
                    lat: p1.lat + (p2.lat - p1.lat) * ratio,
                    lon: p1.lon + (p2.lon - p1.lon) * ratio,
                    alt: p1.alt !== null && p2.alt !== null ? p1.alt + (p2.alt - p1.alt) * ratio : (p1.alt ?? p2.alt),
                    dist: p1.dist !== null && p2.dist !== null ? p1.dist + (p2.dist - p1.dist) * ratio : (p1.dist ?? p2.dist),
                    hr: p1.hr !== null && p2.hr !== null ? Math.round(p1.hr + (p2.hr - p1.hr) * ratio) : (p1.hr ?? p2.hr),
                    cadence: p1.cadence !== null && p2.cadence !== null ? Math.round(p1.cadence + (p2.cadence - p1.cadence) * ratio) : (p1.cadence ?? p2.cadence)
                });
            }
        }

        // Step 3: Split into contiguous moving vs genuine-pause segments and smooth each moving segment
        const smoothed = [];
        let currentSegment = [];
        let currentIsStop = null;

        const flushSegment = (seg, isStop) => {
            if (seg.length === 0) return;
            if (isStop || options.gpsSmooth === 'none') {
                for (const pt of seg) smoothed.push({ ...pt });
            } else {
                const smoothedSeg = smoothSegment(seg, options.gpsSmooth, options.window, options.passes);
                for (const pt of smoothedSeg) smoothed.push(pt);
            }
        };

        for (let i = 0; i < resampled.length; i++) {
            const curMs = resampled[i].time.getTime();
            const isStop = genuineStops.some(s => curMs > s.fromMs && curMs < s.toMs);

            if (currentIsStop !== null && isStop !== currentIsStop) {
                flushSegment(currentSegment, currentIsStop);
                currentSegment = [];
            }
            currentIsStop = isStop;
            currentSegment.push(resampled[i]);
        }
        flushSegment(currentSegment, currentIsStop);

        // Anchor first and last coordinates and align start distance
        if (smoothed.length > 0) {
            smoothed[0].lat = cleanedPoints[0].lat;
            smoothed[0].lon = cleanedPoints[0].lon;
            smoothed[0].alt = cleanedPoints[0].alt;
            smoothed[smoothed.length - 1].lat = cleanedPoints[cleanedPoints.length - 1].lat;
            smoothed[smoothed.length - 1].lon = cleanedPoints[cleanedPoints.length - 1].lon;
            smoothed[smoothed.length - 1].alt = cleanedPoints[cleanedPoints.length - 1].alt;

            const origStartDist = cleanedPoints[0].dist ?? 0;
            const curStartDist = smoothed[0].dist ?? 0;
            const distOffset = curStartDist - origStartDist;

            for (let i = 0; i < smoothed.length; i++) {
                if (smoothed[i].dist !== null) {
                    smoothed[i].dist = Math.max(0, smoothed[i].dist - distOffset);
                }
            }
            smoothed[0].dist = origStartDist;
        }

        // Scale final distance to match original total distance
        const targetTotalDist = cleanedPoints[cleanedPoints.length - 1].dist;
        const currentEndDist = smoothed[smoothed.length - 1].dist;
        if (targetTotalDist && currentEndDist && currentEndDist > 0) {
            const scale = targetTotalDist / currentEndDist;
            for (let i = 0; i < smoothed.length; i++) {
                if (smoothed[i].dist !== null) {
                    smoothed[i].dist *= scale;
                }
            }
            smoothed[smoothed.length - 1].dist = targetTotalDist;
        }

        // Ensure DistanceMeters is monotonically non-decreasing (can dip slightly with Savitzky-Golay)
        for (let i = 1; i < smoothed.length; i++) {
            if (smoothed[i].dist !== null && smoothed[i - 1].dist !== null && smoothed[i].dist < smoothed[i - 1].dist) {
                smoothed[i].dist = smoothed[i - 1].dist;
            }
        }

        const newStats = calcStats(smoothed, options.movingThreshold);
        const jitterReduction = origStats.avgHeadingJitter > 0
            ? (((origStats.avgHeadingJitter - newStats.avgHeadingJitter) / origStats.avgHeadingJitter) * 100).toFixed(1)
            : '0.0';

        // Build new Trackpoints XML
        let trackpointsXml = '';
        for (let i = 0; i < smoothed.length; i++) {
            const pt = smoothed[i];
            const timeStr = formatOffsetDate(pt.time, timeOffset);

            trackpointsXml += `                    <Trackpoint>\n`;
            trackpointsXml += `                        <Time>${timeStr}</Time>\n`;
            trackpointsXml += `                        <Position>\n`;
            trackpointsXml += `                            <LatitudeDegrees>${pt.lat.toFixed(14)}</LatitudeDegrees>\n`;
            trackpointsXml += `                            <LongitudeDegrees>${pt.lon.toFixed(14)}</LongitudeDegrees>\n`;
            trackpointsXml += `                        </Position>\n`;
            if (pt.alt !== null && !isNaN(pt.alt)) {
                trackpointsXml += `                        <AltitudeMeters>${pt.alt.toFixed(3)}</AltitudeMeters>\n`;
            }
            if (pt.dist !== null && !isNaN(pt.dist)) {
                trackpointsXml += `                        <DistanceMeters>${pt.dist.toFixed(3)}</DistanceMeters>\n`;
            }
            if (pt.hr !== null && !isNaN(pt.hr)) {
                trackpointsXml += `                        <HeartRateBpm>\n`;
                trackpointsXml += `                            <Value>${pt.hr}</Value>\n`;
                trackpointsXml += `                        </HeartRateBpm>\n`;
            }
            if (pt.cadence !== null && !isNaN(pt.cadence)) {
                trackpointsXml += `                        <Cadence>${pt.cadence}</Cadence>\n`;
            }
            trackpointsXml += `                    </Trackpoint>\n`;
        }

        // Replace <Track>...</Track> block in original XML
        const fixedXml = xmlString.replace(/<Track>[\s\S]*?<\/Track>/, `<Track>\n${trackpointsXml}                </Track>`);

        // Calculate regained time
        const regainedSecs = Math.max(0, newStats.movingSecs - origStats.movingSecs);
        const regainedFormatted = `${Math.floor(regainedSecs / 60)}:${Math.floor(regainedSecs % 60).toString().padStart(2, '0')}`;

        return {
            origPoints: points,
            smoothedPoints: smoothed,
            genuineStops,
            origStats,
            newStats,
            gapCount,
            totalGapSecs,
            spikesRemoved,
            jitterReduction,
            regainedSecs,
            regainedFormatted,
            fixedXml,
            timeOffset,
            options
        };
    }

    const TcxEngine = {
        SMOOTH_PRESETS,
        haversine,
        bearingDegrees,
        formatOffsetDate,
        removeGpsSpikes,
        smoothSegment,
        calcStats,
        parseTcx,
        normalizeOptions,
        processTcx
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = TcxEngine;
    } else {
        global.TcxEngine = TcxEngine;
    }

})(typeof window !== 'undefined' ? window : this);
