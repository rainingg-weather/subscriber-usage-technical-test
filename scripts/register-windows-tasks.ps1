<#
.SYNOPSIS
    Registers Windows Scheduled Tasks for Q2 Usage Snapshot Automation (08:00, 12:00, 15:00 WIB)
    and daily 30-day CSV snapshot cleanup (00:30 WIB).
.DESCRIPTION
    Windows equivalent of scripts/crontab.example for local Windows environments.
    Assumes the host system clock is set to SE Asia Standard Time (WIB / UTC+7).
#>

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$NodePath = (Get-Command node).Source

$SnapshotAction = New-ScheduledTaskAction `
    -Execute $NodePath `
    -Argument "scripts/snapshot-usage.js" `
    -WorkingDirectory $ProjectRoot

$SnapshotTriggers = @(
    (New-ScheduledTaskTrigger -Daily -At "08:00"),
    (New-ScheduledTaskTrigger -Daily -At "12:00"),
    (New-ScheduledTaskTrigger -Daily -At "15:00")
)

Register-ScheduledTask `
    -TaskName "SubscriberUsageSnapshotWIB" `
    -Action $SnapshotAction `
    -Trigger $SnapshotTriggers `
    -Description "Captures subscriber usage CSV snapshots at 08:00, 12:00, and 15:00 WIB." `
    -Force | Out-Null

$CleanupAction = New-ScheduledTaskAction `
    -Execute $NodePath `
    -Argument "scripts/cleanup-snapshots.js" `
    -WorkingDirectory $ProjectRoot

$CleanupTrigger = New-ScheduledTaskTrigger -Daily -At "00:30"

Register-ScheduledTask `
    -TaskName "SubscriberUsageSnapshotCleanup" `
    -Action $CleanupAction `
    -Trigger $CleanupTrigger `
    -Description "Removes subscriber usage CSV snapshots older than 30 days." `
    -Force | Out-Null

Write-Host "Registered Windows Scheduled Tasks: SubscriberUsageSnapshotWIB and SubscriberUsageSnapshotCleanup"
