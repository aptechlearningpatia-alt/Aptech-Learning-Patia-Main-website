import { StyleSheet } from '@react-pdf/renderer'

import { HEX } from './palette'

/** Site colours for printable documents (syllabus, receipts). */
export const PDF_COLORS = {
  band: HEX.black,
  ink: HEX.ink,
  inkDim: HEX.inkSoft,
  rule: HEX.rule,
  accent: HEX.yellow,
  paper: HEX.paperSunken,
}
const C = PDF_COLORS

/**
 * Page frame shared by every PDF: a black band with the institute name, a
 * bold title, a grid of facts, section rules and a footer. Uses React-PDF's
 * built-in Helvetica so nothing is downloaded.
 */
export const pdfStyles = StyleSheet.create({
  page: {
    paddingTop: 0,
    paddingBottom: 48,
    fontFamily: 'Helvetica',
    fontSize: 10.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  band: {
    backgroundColor: C.band,
    paddingHorizontal: 40,
    paddingVertical: 18,
    borderBottomWidth: 4,
    borderBottomColor: C.accent,
  },
  brand: {
    color: HEX.bandInk,
    fontFamily: 'Helvetica-Bold',
    fontSize: 18,
  },
  bandLabel: {
    color: HEX.bandInkSoft,
    fontSize: 9,
    marginTop: 2,
  },
  body: { paddingHorizontal: 40, paddingTop: 22 },
  title: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 26,
    lineHeight: 1.15,
    marginBottom: 8,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: C.rule,
    marginBottom: 18,
  },
  fact: {
    width: '33.33%',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: C.rule,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  factLabel: { fontSize: 8, color: C.inkDim },
  factValue: { fontFamily: 'Helvetica-Bold', fontSize: 10.5 },
  h2: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 15,
    borderTopWidth: 1,
    borderTopColor: C.rule,
    paddingTop: 8,
    marginTop: 6,
    marginBottom: 8,
  },
  footerRule: {
    position: 'absolute',
    bottom: 34,
    left: 40,
    right: 40,
    borderTopWidth: 1,
    borderTopColor: C.rule,
  },
  footerLeft: { position: 'absolute', bottom: 20, left: 40, fontSize: 8, color: C.inkDim },
  footerRight: {
    position: 'absolute',
    bottom: 20,
    left: 40,
    right: 40,
    textAlign: 'right',
    fontSize: 8,
    color: C.inkDim,
  },
})
