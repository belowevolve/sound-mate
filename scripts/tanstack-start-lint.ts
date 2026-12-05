import { fileURLToPath } from "node:url"
import start from "@tanstack/eslint-plugin-start"
import {
  createProgram,
  parseAndGenerateServices,
  simpleTraverse,
} from "@typescript-eslint/typescript-estree"

type StartRule = (typeof start.rules)[keyof typeof start.rules]
type RuleContext = Parameters<StartRule["create"]>[0]

const tsconfig = fileURLToPath(new URL("../tsconfig.json", import.meta.url))
const parsedFiles = new WeakMap<
  RuleContext["sourceCode"]["ast"],
  ReturnType<typeof parseAndGenerateServices>
>()
let program: ReturnType<typeof createProgram> | undefined

// Keep this in sync with Start's route and server roots. A backslash can
// introduce an escaped identifier or directive that the rules still see.
const startEntry =
  /use client|createFileRoute|createRootRoute|renderServerComponent|createCompositeComponent|\\/

// Oxlint's JS context lacks TypeScript parser services (oxc#19596).
// Use a single TypeScript Program for this CLI run and give Start its own typed AST.
function withTypeInformation(rule: StartRule) {
  return {
    ...rule,
    create(context: RuleContext) {
      const { sourceCode } = context
      if (!startEntry.test(sourceCode.text)) return {}

      let parsed = parsedFiles.get(sourceCode.ast)
      if (!parsed) {
        program ??= createProgram(tsconfig)
        parsed = parseAndGenerateServices(sourceCode.text, {
          filePath: context.filename,
          programs: [program],
          range: true,
          loc: true,
        })
        parsedFiles.set(sourceCode.ast, parsed)
      }

      const { ast, services } = parsed
      const typedSource = Object.create(sourceCode, {
        ast: { value: ast },
        parserServices: { value: services },
      })
      const typedContext = Object.create(context, { sourceCode: { value: typedSource } })
      const visitors = rule.create(typedContext)

      return {
        Program() {
          visitors.Program?.(ast)
          const visitCall = visitors.CallExpression
          if (!visitCall) return

          simpleTraverse(
            ast,
            {
              enter(node) {
                if (node.type === "CallExpression") visitCall(node)
              },
            },
            true,
          )
        },
      }
    },
  }
}

export default {
  meta: start.meta,
  rules: {
    "no-async-client-component": withTypeInformation(start.rules["no-async-client-component"]),
    "no-client-code-in-server-component": withTypeInformation(
      start.rules["no-client-code-in-server-component"],
    ),
  },
}
