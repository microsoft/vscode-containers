#!/bin/sh
# Copyright (c) Microsoft Corporation. All rights reserved.
# Licensed under the MIT License. See LICENSE.md in the project root for license information.
# pnpm tokenHelper for the azcode feed; see docs/build-and-dev.md (Package registry).
exec az account get-access-token --tenant 72f988bf-86f1-41af-91ab-2d7cd011db47 --resource 499b84ac-1321-427f-aa17-267ca6975798 --query accessToken -o tsv
