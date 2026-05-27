import { z } from "zod";
import {
  bracketPlacementMethods,
  competitionModes,
  scoringFormats
} from "./constants";

export const teamSchema = z.object({
  name: z.string().trim().min(1, "Team name is required."),
  coachName: z.string().trim().optional().nullable(),
  playerList: z.array(z.string().trim()).default([]),
  logoUrl: z.string().url().optional().nullable()
});

const baseMatchSchema = z.object({
  teamAId: z.string().uuid(),
  teamBId: z.string().uuid(),
  competitionMode: z.enum(competitionModes),
  scoringFormat: z.enum(scoringFormats),
  scheduledDateTime: z.string().datetime().optional().nullable(),
  venueOrCourt: z.string().trim().optional().nullable(),
  displayNotes: z.string().trim().optional().nullable(),
  tournamentId: z.string().uuid().optional().nullable()
});

export const matchSchema = baseMatchSchema
  .superRefine((value, ctx) => {
    if (value.teamAId === value.teamBId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A match requires two different teams.",
        path: ["teamBId"]
      });
    }

    if (value.competitionMode === "best_of_3" && value.scoringFormat !== "best_of_3") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Best-of-3 matches must use best_of_3 scoring.",
        path: ["scoringFormat"]
      });
    }

    if (value.competitionMode === "single_set" && value.scoringFormat !== "single_set") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Single-set matches must use single_set scoring.",
        path: ["scoringFormat"]
      });
    }

    if (value.competitionMode === "double_elimination" && !value.tournamentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Tournament matches require a tournament ID.",
        path: ["tournamentId"]
      });
    }
  });

export const matchUpdateSchema = baseMatchSchema.partial();

export const scoreSchema = z.object({
  setNumber: z.number().int().min(1).max(3),
  teamAScore: z.number().int().min(0),
  teamBScore: z.number().int().min(0)
});

export const scoreCorrectionSchema = z
  .object({
    setNumber: z.number().int().min(1).max(3).optional(),
    teamAScore: z.number().int().min(0).optional(),
    teamBScore: z.number().int().min(0).optional(),
    sets: z.array(scoreSchema).optional(),
    correctionReason: z.string().trim().optional().nullable()
  })
  .superRefine((value, ctx) => {
    const hasSingle =
      value.setNumber !== undefined ||
      value.teamAScore !== undefined ||
      value.teamBScore !== undefined;

    if (hasSingle && value.sets) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide either one set correction or a sets array, not both."
      });
    }

    if (!hasSingle && !value.sets) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A correction must include set fields or a sets array."
      });
    }

    if (hasSingle && (value.setNumber === undefined || value.teamAScore === undefined || value.teamBScore === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Single correction requires setNumber, teamAScore, and teamBScore."
      });
    }

    if (value.sets) {
      const seen = new Set<number>();
      for (const set of value.sets) {
        if (seen.has(set.setNumber)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Duplicate setNumber values are not allowed.",
            path: ["sets"]
          });
        }
        seen.add(set.setNumber);
      }
    }
  });

export const tournamentSchema = z.object({
  name: z.string().trim().min(1, "Tournament name is required."),
  startDate: z.string().min(1, "Start date is required."),
  matchScoringFormat: z.enum(scoringFormats),
  grandFinalScoringFormat: z.enum(scoringFormats),
  bracketResetEnabled: z.boolean().default(true),
  placementMethod: z.enum(bracketPlacementMethods).default("order_added"),
  teamIds: z.array(z.string().uuid()).min(4).max(16)
});
