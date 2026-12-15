import { Component } from '@angular/core'
import { TranslateService } from '@ngx-translate/core'

@Component({ selector: 'app-home', templateUrl: './home.component.html' })
export class HomeComponent {
  public error: string | undefined

  public constructor(private readonly translate: TranslateService) {}

  public save(): void {
    this.error = undefined
  }

  public cancel(): void {
    this.error = 'UNKNOWN'
  }
}
