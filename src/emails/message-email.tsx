import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components'

import { HEX } from '@/components/blueprint/palette'

/** The site palette, inlined for email clients. */
const C = {
  page: HEX.paper,
  card: HEX.paperRaised,
  band: HEX.black,
  bandInk: HEX.bandInk,
  ink: HEX.ink,
  inkDim: HEX.inkSoft,
  rule: HEX.rule,
  accent: HEX.yellow,
  onInk: HEX.paperRaised,
}

export type EmailFact = { label: string; value: string }

export type MessageEmailProps = {
  lang: string
  brand: string
  preview: string
  heading: string
  paragraphs: string[]
  facts?: EmailFact[]
  action?: { label: string; href: string }
  footer: string
}

/**
 * The one email layout: a black band with the wordmark over a yellow rule, a
 * white body with an optional table of facts, and one pill-shaped action.
 */
export function MessageEmail({
  lang,
  brand,
  preview,
  heading,
  paragraphs,
  facts,
  action,
  footer,
}: MessageEmailProps) {
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          margin: 0,
          backgroundColor: C.page,
          fontFamily: 'Arial, Helvetica, sans-serif',
          color: C.ink,
        }}
      >
        <Container style={{ maxWidth: 560, margin: '0 auto', backgroundColor: C.card }}>
          <Section
            style={{
              backgroundColor: C.band,
              padding: '20px 28px',
              borderBottom: `3px solid ${C.accent}`,
            }}
          >
            <Text
              style={{
                margin: 0,
                color: C.bandInk,
                fontSize: 24,
                fontWeight: 700,
                fontFamily: 'Arial, Helvetica, sans-serif',
              }}
            >
              {brand}
            </Text>
          </Section>
          <Section style={{ padding: '28px' }}>
            <Heading
              as="h1"
              style={{
                margin: '0 0 16px',
                fontSize: 24,
                lineHeight: '30px',
                color: C.ink,
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontWeight: 700,
              }}
            >
              {heading}
            </Heading>
            {paragraphs.map((p) => (
              <Text
                key={p}
                style={{ fontSize: 16, lineHeight: '24px', margin: '0 0 14px', color: C.ink }}
              >
                {p}
              </Text>
            ))}
            {facts && facts.length > 0 && (
              <Section style={{ border: `1px solid ${C.rule}`, margin: '20px 0' }}>
                {facts.map((fact) => (
                  <Row key={fact.label} style={{ borderBottom: `1px solid ${C.rule}` }}>
                    <Column
                      style={{
                        width: '34%',
                        padding: '10px 12px',
                        fontSize: 13,
                        color: C.inkDim,
                        verticalAlign: 'top',
                      }}
                    >
                      {fact.label}
                    </Column>
                    <Column
                      style={{
                        padding: '10px 12px',
                        fontSize: 15,
                        fontWeight: 700,
                        verticalAlign: 'top',
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {fact.value}
                    </Column>
                  </Row>
                ))}
              </Section>
            )}
            {action && (
              <Button
                href={action.href}
                style={{
                  backgroundColor: C.ink,
                  color: C.onInk,
                  borderRadius: 999,
                  padding: '14px 24px',
                  fontWeight: 600,
                  fontSize: 16,
                  textDecoration: 'none',
                }}
              >
                {action.label}
              </Button>
            )}
          </Section>
          <Hr style={{ borderColor: C.rule, margin: 0 }} />
          <Section style={{ padding: '16px 28px' }}>
            <Text style={{ margin: 0, fontSize: 13, lineHeight: '20px', color: C.inkDim }}>
              {footer}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
