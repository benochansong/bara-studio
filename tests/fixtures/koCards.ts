import { createCanvas } from '@napi-rs/canvas'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function cards(dir: string) {
  for (let i = 0; i < 7; i++) {
    const path = join(dir, 'Card' + i + '.png')
    if (existsSync(path)) continue
    const canvas = createCanvas(1920, 1080),
      g = canvas.getContext('2d')
    const color = ['#81dbff', '#ffd166', '#ffa571', '#68d8ed', '#99abff', '#72e6b5', '#81dbff'][i]
    const gradient = g.createRadialGradient(1510, 440, 20, 1490, 430, 1300)
    gradient.addColorStop(0, '#20374a')
    gradient.addColorStop(1, '#091321')
    g.fillStyle = gradient
    g.fillRect(0, 0, 1920, 1080)
    g.fillStyle = '#ffffff1b'
    for (let y = 60; y < 1080; y += 38) for (let x = 900; x < 1920; x += 38) g.fillRect(x, y, 2, 2)
    const text = (s: string, x: number, y: number, size: number, c = '#f4f7ff') => {
      g.fillStyle = c
      g.font = 'bold ' + size + 'px "Malgun Gothic", sans-serif'
      g.fillText(s, x, y)
    }
    const stroke = (coords: number[], width = 6, c = color) => {
      g.beginPath()
      g.lineWidth = width
      g.strokeStyle = c
      g.lineJoin = 'round'
      g.moveTo(coords[0], coords[1])
      for (let j = 2; j < coords.length; j += 2) g.lineTo(coords[j], coords[j + 1])
      g.stroke()
    }
    const ring = (x: number, y: number, r: number, w = 6, c = color) => {
      g.beginPath()
      g.arc(x, y, r, 0, 2 * Math.PI)
      g.strokeStyle = c
      g.lineWidth = w
      g.stroke()
    }
    text('BARA    /    STUDIO', 120, 115, 32)
    text('FIELD GUIDE      0' + (i + 1) + '   /   07', 1430, 115, 25, color)
    stroke([120, 160, 1800, 160], 2, '#385364')
    const title = [
      '미래를 준비하는',
      '전기설비',
      '산업안전',
      '공조냉동',
      '산업용 로봇',
      '데이터센터',
      '우리 주변의 기술'
    ][i]
    text(
      [
        'INDUSTRIAL TECHNOLOGY',
        '01    ELECTRICAL SYSTEMS',
        '02    INDUSTRIAL SAFETY',
        '03    CLIMATE CONTROL',
        '04    INDUSTRIAL ROBOTS',
        '05    DATA CENTERS',
        'FIELD NOTES'
      ][i],
      120,
      355,
      31,
      color
    )
    text(title, 116, 490, 93)
    text(
      [
        '5가지 산업 기술 분야',
        '전압과 전력의 단위',
        '장비 번호와 반복 횟수',
        '공간에 따른 온도 변화',
        '센서와 제어 장치',
        '저장 용량과 전송 속도',
        '숫자와 단위 읽기'
      ][i],
      120,
      598,
      52,
      color
    )
    text(
      [
        '한 건물의 하루를 따라가며',
        '220 V     /     15 kW',
        '3번 장비    /    3번 반복',
        '−10 °C     /     25 °C',
        'PLC     /     20개',
        '32 GB     /     1 Gbps',
        'BARA STUDIO'
      ][i],
      120,
      712,
      36,
      '#d5e0ed'
    )
    for (let j = 0; j < 7; j++) {
      g.fillStyle = j <= i ? color : '#344357'
      g.fillRect(120 + j * 96, 780, 82, 6)
    }
    text('발음 실습용 예시 수치', 1480, 785, 25, '#9cafbd')
    g.translate(1430, 462)
    ring(0, 0, 253, 2, '#3a536a')
    ring(0, 0, 218, 1, '#4e6477')
    if (i === 1) stroke([30, -158, -104, 22, -19, 22, -48, 155, 106, -30, 17, -30, 30, -158], 14)
    else if (i === 2) {
      stroke([0, -157, 159, 120, -159, 120, 0, -157], 13)
      stroke([0, -55, 0, 42], 20)
      ring(0, 83, 8, 9)
    } else if (i === 3)
      for (let j = 0; j < 6; j++) {
        g.rotate(Math.PI / 3)
        stroke([0, 0, 0, 162], 10)
        stroke([-45, 95, 0, 126, 45, 95], 10)
      }
    else if (i === 4) {
      stroke([-140, 137, 70, 137, -85, 137, -85, 90], 14)
      stroke([-85, 18, -120, -80, 48, -122, 121, -36], 28)
      for (const [x, y] of [
        [-85, 53],
        [-120, -80],
        [48, -122]
      ])
        ring(x, y, 28, 11, '#f6faff')
      stroke([93, 20, 93, -25, 155, -25, 155, 20], 10)
    } else if (i === 5)
      for (let j = -1; j <= 1; j++) {
        const y = j * 93
        stroke([-147, y - 36, 147, y - 36, 147, y + 36, -147, y + 36, -147, y - 36], 8)
        ring(-108, y, 8, 8)
        stroke([18, y, 105, y], 6)
      }
    else
      for (let j = 0; j < 5; j++) {
        g.rotate((Math.PI * 2) / 5)
        ring(0, 132, 44, 10)
        stroke([0, 87, 0, 22], 8)
      }
    writeFileSync(path, canvas.toBuffer('image/png'), { flag: 'wx' })
  }
}
