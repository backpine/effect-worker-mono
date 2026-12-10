import { Effect, Layer } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { HttpApiBuilder, HttpApiMiddleware, HttpApiScalar } from "effect/http-api"
import { Worker } from "@repo/cloudflare"
import { WorkerApi } from "@repo/contracts/api"
import type { Database } from "@repo/db/database"
import type { DatabaseConnectionError } from "@repo/domain"
import { HealthGroupLive } from "@/handlers/health"
import { makeUsersGroup } from "@/handlers/users"

/** Initialize the router and its groups once. User handlers build the database layer per request. */
export const makeWorker = (database: Layer.Layer<Database, DatabaseConnectionError>) =>
  Worker.make(
    HttpRouter.toHttpEffect(
      HttpApiBuilder.layer(WorkerApi, { openapiPath: "/api/openapi.json" }).pipe(
        Layer.provide([HealthGroupLive, makeUsersGroup(database)]),
        Layer.provide(HttpApiMiddleware.layerProblemDetails()),
        Layer.merge(HttpApiScalar.layer(WorkerApi, { path: "/api/docs" })),
        Layer.provide(HttpServer.layerServices),
      ),
    ).pipe(Effect.map((fetch) => ({ fetch }))),
  )
